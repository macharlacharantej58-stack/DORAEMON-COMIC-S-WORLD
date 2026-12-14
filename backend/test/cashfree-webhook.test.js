import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import test from "node:test";
import { env } from "../config/env.js";
import { CashfreeWebhookReceipt, Payment, PlatformSettings, User } from "../models/index.js";
import paymentRoutes from "../routes/payments.js";
import { getCashfreeWebhookIdempotencyKey } from "../utils/cashfree.js";

const webhookHandler = paymentRoutes.stack
  .find((layer) => layer.route?.path === "/cashfree/webhook")
  .route.stack.slice(-1)[0].handle;
const secret = "cashfree-webhook-test-secret";
const linkId = "platform-entry";
const idempotencyKey = crypto.createHash("sha256").update("cashfree-test-event").digest("base64");

function paymentLinkEvent(linkStatus = "PAID") {
  const isLifecycleEvent = ["CANCELLED", "EXPIRED"].includes(linkStatus);
  return {
    type: "PAYMENT_LINK_EVENT",
    version: 1,
    event_time: new Date().toISOString(),
    data: {
      cf_link_id: 1576977,
      link_id: linkId,
      link_url: "https://payments-test.cashfree.com/links/platform-entry",
      link_status: linkStatus,
      link_currency: "INR",
      link_amount: "1.00",
      link_amount_paid: linkStatus === "PARTIALLY_PAID" ? "0.50" : "1.00",
      customer_details: { customer_email: "reader@example.com" },
      order: isLifecycleEvent ? null : {
        order_id: "cf_order",
        transaction_id: "cf_payment",
        transaction_status: "SUCCESS",
      },
    },
  };
}

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function deliver({
  event = paymentLinkEvent(),
  timestamp = String(Date.now()),
  version = "1",
  rawBody,
  parsedBody,
  signature,
  key = version === "2025-01-01" ? idempotencyKey : undefined,
} = {}) {
  const body = rawBody || Buffer.from(JSON.stringify(event));
  const generatedSignature = crypto.createHmac("sha256", secret).update(timestamp).update(body).digest("base64");
  const response = createResponse();
  let forwardedError;
  await webhookHandler({
    body: parsedBody || body,
    rawBody: body,
    headers: {
      "x-webhook-signature": signature || generatedSignature,
      "x-webhook-timestamp": timestamp,
      "x-webhook-version": version,
      ...(key ? { "x-idempotency-key": key } : {}),
    },
  }, response, (error) => { forwardedError = error; });
  if (forwardedError) throw forwardedError;
  return response;
}

test("Cashfree validation-only mode validates signed events without database access", async () => {
  const original = {
    secret: env.cashfreeWebhookSecret,
    validated: env.cashfreeWebhookValidated,
    linkId: env.cashfreePlatformLinkId,
    paymentFindOne: Payment.findOne,
    receiptFindOne: CashfreeWebhookReceipt.findOne,
  };
  let databaseQueried = false;
  try {
    env.cashfreeWebhookSecret = secret;
    env.cashfreeWebhookValidated = false;
    env.cashfreePlatformLinkId = linkId;
    Payment.findOne = CashfreeWebhookReceipt.findOne = () => {
      databaseQueried = true;
      throw new Error("Validation-only mode must not access payment or receipt records");
    };

    const response = await deliver();
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, {
      received: true,
      processed: false,
      validationOnly: true,
      paymentState: "paid",
    });
    assert.equal(databaseQueried, false);

    const formBody = Buffer.from("type=PAYMENT_LINK_EVENT&version=1");
    const formResponse = await deliver({ rawBody: formBody, parsedBody: paymentLinkEvent() });
    assert.equal(formResponse.statusCode, 200);
    assert.equal(formResponse.body.paymentState, "paid");
    assert.equal(databaseQueried, false);
  } finally {
    env.cashfreeWebhookSecret = original.secret;
    env.cashfreeWebhookValidated = original.validated;
    env.cashfreePlatformLinkId = original.linkId;
    Payment.findOne = original.paymentFindOne;
    CashfreeWebhookReceipt.findOne = original.receiptFindOne;
  }
});

test("rejects invalid signatures and stale timestamps", async () => {
  const original = {
    secret: env.cashfreeWebhookSecret,
    validated: env.cashfreeWebhookValidated,
    linkId: env.cashfreePlatformLinkId,
  };
  try {
    env.cashfreeWebhookSecret = secret;
    env.cashfreeWebhookValidated = false;
    env.cashfreePlatformLinkId = linkId;

    const invalidSignature = await deliver({ signature: "invalid" });
    assert.equal(invalidSignature.statusCode, 401);

    const staleTimestamp = String(Date.now() - 25 * 60 * 60 * 1000);
    const stale = await deliver({ timestamp: staleTimestamp });
    assert.equal(stale.statusCode, 400);
    assert.match(stale.body.message, /timestamp is stale/);
  } finally {
    env.cashfreeWebhookSecret = original.secret;
    env.cashfreeWebhookValidated = original.validated;
    env.cashfreePlatformLinkId = original.linkId;
  }
});

test("acknowledges a previously processed idempotency key even when its retry timestamp is old", async () => {
  const original = {
    secret: env.cashfreeWebhookSecret,
    validated: env.cashfreeWebhookValidated,
    linkId: env.cashfreePlatformLinkId,
    receiptFindOne: CashfreeWebhookReceipt.findOne,
    paymentFindOne: Payment.findOne,
  };
  const timestamp = String(Date.now() - 25 * 60 * 60 * 1000);
  const body = Buffer.from(JSON.stringify(paymentLinkEvent()));
  const keyHash = getCashfreeWebhookIdempotencyKey(body, idempotencyKey, "2025-01-01");
  let paymentQueried = false;
  try {
    env.cashfreeWebhookSecret = secret;
    env.cashfreeWebhookValidated = true;
    env.cashfreePlatformLinkId = linkId;
    CashfreeWebhookReceipt.findOne = async (filter) => {
      assert.equal(filter.idempotencyKeyHash, keyHash);
      return { status: "processed" };
    };
    Payment.findOne = () => {
      paymentQueried = true;
      throw new Error("Duplicate webhook must not process a payment twice");
    };

    const response = await deliver({ timestamp, version: "2025-01-01", rawBody: body });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, { received: true, processed: true, duplicate: true });
    assert.equal(paymentQueried, false);
  } finally {
    env.cashfreeWebhookSecret = original.secret;
    env.cashfreeWebhookValidated = original.validated;
    env.cashfreePlatformLinkId = original.linkId;
    CashfreeWebhookReceipt.findOne = original.receiptFindOne;
    Payment.findOne = original.paymentFindOne;
  }
});

test("validation-only mode recognizes pending, cancelled, and expired Payment Link events", async () => {
  const original = {
    secret: env.cashfreeWebhookSecret,
    validated: env.cashfreeWebhookValidated,
    linkId: env.cashfreePlatformLinkId,
  };
  try {
    env.cashfreeWebhookSecret = secret;
    env.cashfreeWebhookValidated = false;
    env.cashfreePlatformLinkId = linkId;
    for (const [status, expected] of [
      ["PARTIALLY_PAID", "pending"],
      ["CANCELLED", "cancelled"],
      ["EXPIRED", "expired"],
    ]) {
      const response = await deliver({ event: paymentLinkEvent(status) });
      assert.equal(response.statusCode, 200);
      assert.equal(response.body.paymentState, expected);
      assert.equal(response.body.validationOnly, true);
    }
  } finally {
    env.cashfreeWebhookSecret = original.secret;
    env.cashfreeWebhookValidated = original.validated;
    env.cashfreePlatformLinkId = original.linkId;
  }
});

test("processing mode records expired/cancelled link events without creating payer payments", async () => {
  const original = {
    secret: env.cashfreeWebhookSecret,
    validated: env.cashfreeWebhookValidated,
    linkId: env.cashfreePlatformLinkId,
    receiptFindOne: CashfreeWebhookReceipt.findOne,
    receiptCreate: CashfreeWebhookReceipt.create,
    receiptFindOneAndUpdate: CashfreeWebhookReceipt.findOneAndUpdate,
    paymentFindOne: Payment.findOne,
  };
  const receipts = [];
  try {
    env.cashfreeWebhookSecret = secret;
    env.cashfreeWebhookValidated = true;
    env.cashfreePlatformLinkId = linkId;
    CashfreeWebhookReceipt.findOne = async ({ idempotencyKeyHash: keyHash }) => (
      receipts.find((receipt) => receipt.idempotencyKeyHash === keyHash) || null
    );
    CashfreeWebhookReceipt.create = async (data) => {
      const receipt = { ...data, _id: `receipt-${receipts.length + 1}` };
      receipts.push(receipt);
      return receipt;
    };
    CashfreeWebhookReceipt.findOneAndUpdate = async ({ _id }, update) => {
      const receipt = receipts.find((item) => item._id === _id);
      Object.assign(receipt, update.$set);
      return receipt;
    };
    Payment.findOne = () => {
      throw new Error("Link lifecycle events do not identify a payer payment");
    };

    for (const [linkStatus, expected] of [["CANCELLED", "cancelled"], ["EXPIRED", "expired"]]) {
      const response = await deliver({ event: paymentLinkEvent(linkStatus) });
      assert.equal(response.statusCode, 200);
      assert.equal(response.body.processed, true);
      assert.equal(response.body.paymentState, expected);
    }
    assert.deepEqual(receipts.map((receipt) => [receipt.status, receipt.paymentState]), [
      ["processed", "cancelled"],
      ["processed", "expired"],
    ]);
  } finally {
    env.cashfreeWebhookSecret = original.secret;
    env.cashfreeWebhookValidated = original.validated;
    env.cashfreePlatformLinkId = original.linkId;
    CashfreeWebhookReceipt.findOne = original.receiptFindOne;
    CashfreeWebhookReceipt.create = original.receiptCreate;
    CashfreeWebhookReceipt.findOneAndUpdate = original.receiptFindOneAndUpdate;
    Payment.findOne = original.paymentFindOne;
  }
});

test("processing mode verifies successful payment with Cashfree before idempotently activating the matching user", async () => {
  const originals = {
    secret: env.cashfreeWebhookSecret,
    validated: env.cashfreeWebhookValidated,
    linkId: env.cashfreePlatformLinkId,
    clientId: env.cashfreeClientId,
    clientSecret: env.cashfreeClientSecret,
    environment: env.cashfreeEnvironment,
    fetch: globalThis.fetch,
    receiptFindOne: CashfreeWebhookReceipt.findOne,
    receiptCreate: CashfreeWebhookReceipt.create,
    receiptFindOneAndUpdate: CashfreeWebhookReceipt.findOneAndUpdate,
    receiptDeleteOne: CashfreeWebhookReceipt.deleteOne,
    paymentFindOne: Payment.findOne,
    paymentCreate: Payment.create,
    settingsFindOne: PlatformSettings.findOne,
    userFindOne: User.findOne,
    userFindOneAndUpdate: User.findOneAndUpdate,
  };
  const user = {
    _id: new mongoose.Types.ObjectId(),
    email: "reader@example.com",
    emailVerified: true,
    isActive: true,
    accessPaid: false,
  };
  const receipts = [];
  const payments = [];
  const requests = [];
  let activationCount = 0;
  try {
    env.cashfreeWebhookSecret = secret;
    env.cashfreeWebhookValidated = true;
    env.cashfreePlatformLinkId = linkId;
    env.cashfreeClientId = "cashfree-test-client";
    env.cashfreeClientSecret = "cashfree-test-secret";
    env.cashfreeEnvironment = "production";

    globalThis.fetch = async (url, options) => {
      requests.push(url);
      assert.equal(options.headers["x-api-version"], "2026-01-01");
      if (url.endsWith("/links/platform-entry/orders?status=PAID")) {
        return { ok: true, status: 200, json: async () => [{
          order_id: "cf_order",
          link_id: linkId,
          order_status: "PAID",
          order_amount: 1,
          order_currency: "INR",
          customer_details: { customer_email: user.email },
        }] };
      }
      if (url.endsWith("/orders/cf_order")) {
        return { ok: true, status: 200, json: async () => ({
          order_id: "cf_order",
          order_status: "PAID",
          order_amount: 1,
          order_currency: "INR",
          customer_details: { customer_email: user.email },
        }) };
      }
      if (url.endsWith("/orders/cf_order/payments")) {
        return { ok: true, status: 200, json: async () => [{
          order_id: "cf_order",
          cf_payment_id: "cf_payment",
          payment_status: "SUCCESS",
          payment_currency: "INR",
          payment_amount: 1,
          payment_completion_time: "2026-12-13T10:01:00Z",
        }] };
      }
      throw new Error(`Unexpected Cashfree API request: ${url}`);
    };
    CashfreeWebhookReceipt.findOne = async ({ idempotencyKeyHash: keyHash }) => receipts.find((item) => item.idempotencyKeyHash === keyHash) || null;
    CashfreeWebhookReceipt.create = async (data) => {
      const receipt = { ...data, _id: `receipt-${receipts.length + 1}` };
      receipts.push(receipt);
      return receipt;
    };
    CashfreeWebhookReceipt.findOneAndUpdate = async ({ _id }, update) => {
      const receipt = receipts.find((item) => item._id === _id);
      Object.assign(receipt, update.$set);
      return receipt;
    };
    CashfreeWebhookReceipt.deleteOne = async () => ({ deletedCount: 1 });
    Payment.findOne = async (filter) => {
      if (filter.cashfreeOrderId) {
        return payments.find((item) => item.cashfreeOrderId === filter.cashfreeOrderId && item.status === filter.status) || null;
      }
      return payments.find((item) => item.cashfreeTransactionId === filter.cashfreeTransactionId) || null;
    };
    Payment.create = async (data) => {
      const payment = { ...data, _id: new mongoose.Types.ObjectId(), async save() {} };
      payments.push(payment);
      return payment;
    };
    PlatformSettings.findOne = () => ({ select: async () => ({ platformAccessDurationDays: 365 }) });
    User.findOne = async () => user;
    User.findOneAndUpdate = async (_filter, update) => {
      activationCount += 1;
      Object.assign(user, update.$set);
    };

    const event = paymentLinkEvent();
    const first = await deliver({ event, version: "2025-01-01" });
    const second = await deliver({ event, version: "2025-01-01" });
    assert.equal(first.statusCode, 200);
    assert.equal(first.body.processed, true);
    assert.deepEqual(second.body, { received: true, processed: true, duplicate: true });
    assert.equal(requests.length, 3);
    assert.equal(payments.length, 1);
    assert.equal(payments[0].cashfreeOrderId, "cf_order");
    assert.equal(payments[0].cashfreeTransactionId, "cf_payment");
    assert.equal(payments[0].user, user._id);
    assert.equal(payments[0].status, "paid");
    assert.equal(user.accessPaid, true);
    assert.equal(user.accessPaymentId, payments[0]._id);
    assert.equal(activationCount, 1);
  } finally {
    env.cashfreeWebhookSecret = originals.secret;
    env.cashfreeWebhookValidated = originals.validated;
    env.cashfreePlatformLinkId = originals.linkId;
    env.cashfreeClientId = originals.clientId;
    env.cashfreeClientSecret = originals.clientSecret;
    env.cashfreeEnvironment = originals.environment;
    globalThis.fetch = originals.fetch;
    CashfreeWebhookReceipt.findOne = originals.receiptFindOne;
    CashfreeWebhookReceipt.create = originals.receiptCreate;
    CashfreeWebhookReceipt.findOneAndUpdate = originals.receiptFindOneAndUpdate;
    CashfreeWebhookReceipt.deleteOne = originals.receiptDeleteOne;
    Payment.findOne = originals.paymentFindOne;
    Payment.create = originals.paymentCreate;
    PlatformSettings.findOne = originals.settingsFindOne;
    User.findOne = originals.userFindOne;
    User.findOneAndUpdate = originals.userFindOneAndUpdate;
  }
});
