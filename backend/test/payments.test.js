import assert from "node:assert/strict";
import mongoose from "mongoose";
import test from "node:test";
import { Payment, PlatformSettings, User } from "../models/index.js";
import { saveCashfreePayment } from "../routes/payments.js";
import { syncVerifiedCashfreePass } from "../services/platform-access.js";

test("verified Cashfree payment activates the matched user once despite webhook retries", async () => {
  const originalMethods = {
    paymentFindOne: Payment.findOne,
    paymentCreate: Payment.create,
    paymentFindOneAndUpdate: Payment.findOneAndUpdate,
    paymentFindById: Payment.findById,
    settingsFindOne: PlatformSettings.findOne,
    userFindOne: User.findOne,
    userFindOneAndUpdate: User.findOneAndUpdate,
  };
  const userId = new mongoose.Types.ObjectId();
  const paymentId = new mongoose.Types.ObjectId();
  const user = { _id: userId, email: "reader@example.com", isActive: true, emailVerified: true, accessPaid: false };
  let payment;
  let createCount = 0;
  let activationCount = 0;

  try {
    PlatformSettings.findOne = () => ({
      select: async () => ({ platformAccessDurationDays: 365 }),
    });
    Payment.findOne = async (filter) => {
      if (filter.cashfreeOrderId) {
        return payment?.cashfreeOrderId === filter.cashfreeOrderId
          && payment.status === filter.status
          ? payment
          : null;
      }
      return payment?.cashfreeTransactionId === filter.cashfreeTransactionId ? payment : null;
    };
    Payment.create = async (data) => {
      createCount += 1;
      payment = { ...data, _id: paymentId, createdAt: new Date(), async save() {} };
      return payment;
    };
    Payment.findOneAndUpdate = async () => payment;
    Payment.findById = async () => payment;
    User.findOne = async () => user;
    User.findOneAndUpdate = async (_filter, update) => {
      activationCount += 1;
      Object.assign(user, update.$set);
    };

    const details = {
      orderId: "cashfree-order",
      transactionId: "cashfree-payment",
      customerEmail: "reader@example.com",
      status: "paid",
    };
    await saveCashfreePayment(details, user);
    const firstExpiry = payment.expiresAt;
    await saveCashfreePayment(details, user);
    await saveCashfreePayment({ ...details, transactionId: "cashfree-payment-retry" }, user);

    assert.equal(createCount, 1);
    assert.equal(activationCount, 1);
    assert.equal(payment.cashfreeOrderId, details.orderId);
    assert.equal(payment.cashfreeTransactionId, details.transactionId);
    assert.equal(payment.user, userId);
    assert.equal(payment.amount, 100);
    assert.equal(payment.status, "paid");
    assert.equal(payment.expiresAt, firstExpiry);
    assert.equal(user.accessPaid, true);
    assert.equal(user.accessPaymentId, paymentId);
    assert.equal(user.accessExpiresAt, firstExpiry);
  } finally {
    Payment.findOne = originalMethods.paymentFindOne;
    Payment.create = originalMethods.paymentCreate;
    Payment.findOneAndUpdate = originalMethods.paymentFindOneAndUpdate;
    Payment.findById = originalMethods.paymentFindById;
    PlatformSettings.findOne = originalMethods.settingsFindOne;
    User.findOne = originalMethods.userFindOne;
    User.findOneAndUpdate = originalMethods.userFindOneAndUpdate;
  }
});

test("a verified payment without a linked user is recovered by the authenticated account email", async () => {
  const originalMethods = {
    paymentFindOne: Payment.findOne,
    settingsFindOne: PlatformSettings.findOne,
    userFindOne: User.findOne,
    userFindOneAndUpdate: User.findOneAndUpdate,
    userFindById: User.findById,
  };
  const userId = new mongoose.Types.ObjectId();
  const paymentId = new mongoose.Types.ObjectId();
  const verifiedAt = new Date("2026-12-12T00:00:00.000Z");
  const user = { _id: userId, email: "reader@example.com", isActive: true, emailVerified: true, accessPaid: false };
  const payment = {
    _id: paymentId,
    provider: "cashfree",
    purpose: "platform_access",
    status: "paid",
    amount: 100,
    currency: "INR",
    user: null,
    verifiedAt,
    createdAt: verifiedAt,
    cashfreeOrderId: "cashfree-order",
    cashfreeTransactionId: "cashfree-payment",
    cashfreeCustomerEmail: user.email,
    async save() {},
  };

  try {
    Payment.findOne = () => ({ sort: async () => payment });
    PlatformSettings.findOne = () => ({
      select: async () => ({ platformAccessDurationDays: 365 }),
    });
    User.findOne = async () => user;
    User.findOneAndUpdate = async (_filter, update) => {
      Object.assign(user, update.$set);
    };
    User.findById = async () => user;

    await syncVerifiedCashfreePass(user);

    assert.equal(payment.user, userId);
    assert.equal(payment.expiresAt.toISOString(), "2027-12-12T00:00:00.000Z");
    assert.equal(user.accessPaid, true);
    assert.equal(user.accessPaymentId, paymentId);
    assert.equal(user.accessExpiresAt, payment.expiresAt);
  } finally {
    Payment.findOne = originalMethods.paymentFindOne;
    PlatformSettings.findOne = originalMethods.settingsFindOne;
    User.findOne = originalMethods.userFindOne;
    User.findOneAndUpdate = originalMethods.userFindOneAndUpdate;
    User.findById = originalMethods.userFindById;
  }
});

test("an unverified account cannot recover a Cashfree payment by email", async () => {
  const originalFindOne = Payment.findOne;
  let queried = false;
  try {
    Payment.findOne = () => {
      queried = true;
      throw new Error("Unverified account must not query email-matched payments");
    };
    const user = {
      _id: new mongoose.Types.ObjectId(),
      email: "reader@example.com",
      isActive: true,
      emailVerified: false,
    };
    assert.equal(await syncVerifiedCashfreePass(user), user);
    assert.equal(queried, false);
  } finally {
    Payment.findOne = originalFindOne;
  }
});

test("pending, failed, and cancelled attempts grant no pass; a verified paid retry activates once", async () => {
  const originalMethods = {
    paymentFindOne: Payment.findOne,
    paymentCreate: Payment.create,
    paymentFindOneAndUpdate: Payment.findOneAndUpdate,
    paymentFindById: Payment.findById,
    settingsFindOne: PlatformSettings.findOne,
    userFindOne: User.findOne,
    userFindOneAndUpdate: User.findOneAndUpdate,
  };
  const user = {
    _id: new mongoose.Types.ObjectId(),
    email: "reader@example.com",
    isActive: true,
    emailVerified: true,
    accessPaid: false,
  };
  const records = [];
  let activationCount = 0;

  try {
    PlatformSettings.findOne = () => ({ select: async () => ({ platformAccessDurationDays: 365 }) });
    Payment.findOne = async (filter) => {
      if (filter.cashfreeOrderId) {
        return records.find((record) => record.cashfreeOrderId === filter.cashfreeOrderId && record.status === filter.status) || null;
      }
      return records.find((record) => record.cashfreeTransactionId === filter.cashfreeTransactionId) || null;
    };
    Payment.create = async (data) => {
      const record = { ...data, _id: new mongoose.Types.ObjectId(), async save() {} };
      records.push(record);
      return record;
    };
    Payment.findOneAndUpdate = async (filter, update) => {
      const record = records.find((item) => item._id.equals(filter._id));
      Object.assign(record, update.$set);
      if (update.$unset) delete record.failureReason;
      return record;
    };
    Payment.findById = async (id) => records.find((record) => record._id.equals(id)) || null;
    User.findOne = async () => user;
    User.findOneAndUpdate = async (_filter, update) => {
      activationCount += 1;
      Object.assign(user, update.$set);
    };

    const base = {
      orderId: "cashfree-retry-order",
      customerEmail: user.email,
    };
    await saveCashfreePayment({ ...base, transactionId: "pending-payment", status: "pending" }, user);
    await saveCashfreePayment({ ...base, transactionId: "failed-payment", status: "failed" }, user);
    await saveCashfreePayment({ ...base, transactionId: "cancelled-payment", status: "cancelled" }, user);
    assert.equal(user.accessPaid, false);
    assert.equal(activationCount, 0);

    const paid = await saveCashfreePayment({
      ...base,
      transactionId: "failed-payment",
      status: "paid",
    }, user);
    assert.equal(paid.status, "paid");
    assert.equal(paid.amount, 100);
    assert.equal(paid.currency, "INR");
    assert.equal(activationCount, 1);
    assert.equal(user.accessPaid, true);
    assert.equal(user.accessExpiresAt.getTime() - paid.verifiedAt.getTime(), 365 * 24 * 60 * 60 * 1000);
  } finally {
    Payment.findOne = originalMethods.paymentFindOne;
    Payment.create = originalMethods.paymentCreate;
    Payment.findOneAndUpdate = originalMethods.paymentFindOneAndUpdate;
    Payment.findById = originalMethods.paymentFindById;
    PlatformSettings.findOne = originalMethods.settingsFindOne;
    User.findOne = originalMethods.userFindOne;
    User.findOneAndUpdate = originalMethods.userFindOneAndUpdate;
  }
});
