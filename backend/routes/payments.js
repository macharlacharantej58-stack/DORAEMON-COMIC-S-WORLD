import { Router } from "express";
import rateLimit from "express-rate-limit";
import Razorpay from "razorpay";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { Book, CashfreeWebhookReceipt, Payment, Purchase, User } from "../models/index.js";
import { activateVerifiedCashfreePayment, getPlatformAccessDurationDays, syncVerifiedCashfreePass } from "../services/platform-access.js";
import { findCashfreePlatformPayment, verifyCashfreePlatformPayment } from "../services/cashfree.js";
import { verifySignature } from "../utils/signature.js";
import {
  getCashfreeEntryPayment,
  getCashfreePlatformPayment,
  getCashfreeWebhookIdempotencyKey,
  isCashfreeWebhookTimestampFresh,
  isCashfreeWebhookVersionSupported,
  parseCashfreeWebhookPayload,
  verifyCashfreeWebhookSignature,
} from "../utils/cashfree.js";
import { getPlatformPassExpiry, isPlatformPassActive } from "../utils/access.js";

const router = Router();
const CASHFREE_RECEIPT_LEASE_MS = 5 * 60 * 1000;
const accessRecoveryLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Payment recovery limit reached. Try again later." },
});

async function findCashfreeWebhookReceipt(keyHash) {
  return CashfreeWebhookReceipt.findOne({ idempotencyKeyHash: keyHash });
}

async function claimCashfreeWebhookReceipt(keyHash, eventType, now) {
  try {
    const receipt = await CashfreeWebhookReceipt.create({
      idempotencyKeyHash: keyHash,
      eventType,
      status: "processing",
      receivedAt: now,
    });
    return { receipt };
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const existing = await findCashfreeWebhookReceipt(keyHash);
  if (!existing) throw new Error("Cashfree webhook receipt conflict could not be resolved");
  if (existing.status === "processed") return { duplicate: true };

  const leaseExpiredBefore = new Date(now.getTime() - CASHFREE_RECEIPT_LEASE_MS);
  const reclaimed = await CashfreeWebhookReceipt.findOneAndUpdate(
    { _id: existing._id, status: "processing", receivedAt: { $lte: leaseExpiredBefore } },
    { $set: { receivedAt: now, eventType } },
    { new: true },
  );
  return reclaimed ? { receipt: reclaimed } : { inProgress: true };
}

async function recoverCashfreeWebhookReceipt(keyHash, eventType, now) {
  const existing = await findCashfreeWebhookReceipt(keyHash);
  if (!existing) return null;
  if (existing.status === "processed") return { duplicate: true };
  const leaseExpiredBefore = new Date(now.getTime() - CASHFREE_RECEIPT_LEASE_MS);
  if (existing.receivedAt > leaseExpiredBefore) return { inProgress: true };
  const reclaimed = await CashfreeWebhookReceipt.findOneAndUpdate(
    { _id: existing._id, status: "processing", receivedAt: { $lte: leaseExpiredBefore } },
    { $set: { receivedAt: now, eventType } },
    { new: true },
  );
  return reclaimed ? { receipt: reclaimed } : { inProgress: true };
}

async function completeCashfreeWebhookReceipt(receipt, paymentState) {
  const completed = await CashfreeWebhookReceipt.findOneAndUpdate(
    { _id: receipt._id, status: "processing" },
    { $set: { status: "processed", paymentState, processedAt: new Date() } },
    { new: true },
  );
  if (!completed) throw new Error("Cashfree webhook receipt could not be marked processed");
}

export async function saveCashfreePayment(details, user) {
  const verifiedUser = user?.isActive === true
    && user.emailVerified === true
    && details.customerEmail?.toLowerCase() === user.email.toLowerCase()
    ? user
    : null;
  const filter = { provider: "cashfree", cashfreeTransactionId: details.transactionId };
  const paidOrderFilter = {
    provider: "cashfree",
    purpose: "platform_access",
    cashfreeOrderId: details.orderId,
    status: "paid",
  };
  let payment = await Payment.findOne(filter);
  if (details.status === "paid") {
    payment = await Payment.findOne(paidOrderFilter) || payment;
  }
  if (
    payment
    && ((payment.cashfreeOrderId && payment.cashfreeOrderId !== details.orderId)
      || (payment.cashfreeCustomerEmail && details.customerEmail
        && payment.cashfreeCustomerEmail.toLowerCase() !== details.customerEmail.toLowerCase()))
  ) {
    throw new Error("Cashfree payment identifiers do not match the stored order");
  }
  const status = details.status === "pending" ? "created" : details.status;
  const now = new Date();
  const verifiedAt = details.status === "paid" && details.verifiedAt instanceof Date && !Number.isNaN(details.verifiedAt.getTime())
    ? details.verifiedAt
    : now;
  const activeExpiry = verifiedUser?.accessPaid && verifiedUser.accessExpiresAt > verifiedAt ? verifiedUser.accessExpiresAt : verifiedAt;
  const expiresAt = details.status === "paid"
    ? getPlatformPassExpiry(activeExpiry, await getPlatformAccessDurationDays())
    : undefined;

  if (!payment) {
    try {
      payment = await Payment.create({
        ...(verifiedUser ? { user: verifiedUser._id } : {}),
        provider: "cashfree",
        purpose: "platform_access",
        amount: 100,
        currency: "INR",
        razorpayOrderId: `cashfree_${details.transactionId}`,
        cashfreeOrderId: details.orderId,
        cashfreeTransactionId: details.transactionId,
        ...(details.customerEmail ? { cashfreeCustomerEmail: details.customerEmail } : {}),
        status,
        ...(details.failureReason ? { failureReason: details.failureReason } : {}),
        ...(details.status === "paid" ? { verifiedAt, expiresAt } : {}),
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      payment = await Payment.findOne(filter)
        || (details.status === "paid" ? await Payment.findOne(paidOrderFilter) : null);
      if (!payment) throw error;
    }
  }

  const terminalStatuses = new Set(["paid", "failed", "cancelled"]);
  const shouldPreserveTerminalStatus = terminalStatuses.has(payment.status)
    && ["created", "failed", "cancelled"].includes(status);
  if (payment.status !== "paid" && !shouldPreserveTerminalStatus) {
    const updates = {
      status,
      cashfreeOrderId: details.orderId,
      ...(details.customerEmail ? { cashfreeCustomerEmail: details.customerEmail } : {}),
      ...(details.failureReason ? { failureReason: details.failureReason } : {}),
      ...(details.status === "paid" ? { verifiedAt, expiresAt } : {}),
    };
    try {
      const updatedPayment = await Payment.findOneAndUpdate(
        { _id: payment._id, status: { $ne: "paid" } },
        {
          $set: updates,
          ...(details.status === "paid" ? { $unset: { failureReason: 1 } } : {}),
        },
        { new: true },
      );
      payment = updatedPayment || await Payment.findById(payment._id);
    } catch (error) {
      if (error.code !== 11000 || details.status !== "paid") throw error;
      payment = await Payment.findOne(paidOrderFilter);
      if (!payment) throw error;
    }
  }

  if (verifiedUser && payment.user == null) {
    payment.user = verifiedUser._id;
    await payment.save();
  }
  if (verifiedUser && payment.user?.equals(verifiedUser._id)) await activateVerifiedCashfreePayment(verifiedUser._id, payment);
  return payment;
}

function razorpay() {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) throw Object.assign(new Error("Razorpay is not configured"), { status: 503 });
  return new Razorpay({ key_id: env.razorpayKeyId, key_secret: env.razorpayKeySecret });
}

router.post("/access/order", requireAuth, (req, res) => {
  res.status(410).json({ message: "Platform entry is paid through the Cashfree payment link" });
});

router.post("/verify", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() }).parse(req.body);
    const payment = await Payment.findOne({ razorpayOrderId: data.razorpay_order_id, user: req.user._id });
    if (!payment) return res.status(404).json({ message: "Payment order not found" });
    if (payment.purpose === "platform_access") return res.status(410).json({ message: "Platform entry is verified through Cashfree" });
    if (payment.status === "paid") return res.json({ verified: true, payment });
    const valid = verifySignature(`${data.razorpay_order_id}|${data.razorpay_payment_id}`, data.razorpay_signature, env.razorpayKeySecret);
    if (!valid) return res.status(400).json({ message: "Payment signature verification failed" });
    payment.status = "paid";
    payment.razorpayPaymentId = data.razorpay_payment_id;
    payment.razorpaySignature = data.razorpay_signature;
    payment.verifiedAt = new Date();
    await payment.save();
    await Purchase.findOneAndUpdate(
      { user: req.user._id, book: payment.book },
      { user: req.user._id, book: payment.book, payment: payment._id, amount: payment.amount, source: "payment", status: "active" },
      { upsert: true, new: true },
    );
    res.json({ verified: true, payment });
  } catch (error) { next(error); }
});

async function getAccessStatus(user) {
  const currentUser = await syncVerifiedCashfreePass(user);
  const latestPayment = currentUser.emailVerified === true
    ? await Payment.findOne({
      provider: "cashfree",
      purpose: "platform_access",
      cashfreeCustomerEmail: currentUser.email.toLowerCase(),
      $or: [{ user: currentUser._id }, { user: null }],
    }).sort({ createdAt: -1 })
    : null;
  const active = currentUser.emailVerified === true && isPlatformPassActive(currentUser);
  const status = currentUser.emailVerified !== true ? "email_verification_required"
    : active ? "active"
      : currentUser.accessPaid ? "expired"
        : latestPayment?.status === "failed" ? "failed"
          : latestPayment?.status === "cancelled" ? "cancelled"
            : latestPayment?.status === "created" ? "pending"
              : "unpaid";
  return {
    user: currentUser,
    result: {
      verified: active,
      status,
      emailVerified: currentUser.emailVerified === true,
      expiresAt: currentUser.accessExpiresAt || null,
      payment: latestPayment ? {
        orderId: latestPayment.cashfreeOrderId,
        paymentId: latestPayment.cashfreeTransactionId,
        amount: latestPayment.amount,
        status: latestPayment.status === "created" ? "pending" : latestPayment.status,
        expiresAt: latestPayment.expiresAt || null,
      } : null,
    },
  };
}

router.get("/access/status", requireAuth, async (req, res, next) => {
  try {
    const { result } = await getAccessStatus(req.user);
    res.json(result);
  } catch (error) { next(error); }
});

router.post("/access/recover", requireAuth, accessRecoveryLimit, async (req, res, next) => {
  try {
    if (req.user.emailVerified !== true) {
      return res.status(403).json({
        message: "Verify your account email before recovering a Cashfree payment",
        code: "EMAIL_VERIFICATION_REQUIRED",
      });
    }

    let user = await syncVerifiedCashfreePass(req.user);
    let recovered = false;
    if (!isPlatformPassActive(user)) {
      const verifiedPayment = await findCashfreePlatformPayment(user.email);
      if (verifiedPayment) {
        await saveCashfreePayment(verifiedPayment, user);
        recovered = true;
        user = await User.findById(user._id) || user;
      }
    }
    const { result } = await getAccessStatus(user);
    res.json({ ...result, recovered });
  } catch (error) { next(error); }
});

router.post("/cancel", requireAuth, async (req, res, next) => {
  try {
    const { orderId } = z.object({ orderId: z.string() }).parse(req.body);
    const payment = await Payment.findOneAndUpdate(
      { razorpayOrderId: orderId, user: req.user._id, status: "created" },
      { status: "cancelled", failureReason: "Checkout cancelled by user" },
      { new: true },
    );
    if (!payment) return res.status(404).json({ message: "Pending payment not found" });
    res.json({ cancelled: true });
  } catch (error) { next(error); }
});

router.post("/failure", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({ orderId: z.string(), reason: z.string().max(500).optional() }).parse(req.body);
    const payment = await Payment.findOneAndUpdate(
      { razorpayOrderId: data.orderId, user: req.user._id, status: "created" },
      { status: "failed", failureReason: data.reason || "Payment failed" },
      { new: true },
    );
    if (!payment) return res.status(404).json({ message: "Pending payment not found" });
    res.json({ recorded: true });
  } catch (error) { next(error); }
});

router.post("/book/:bookId/order", requireAuth, async (req, res, next) => {
  try {
    const book = await Book.findOne({ _id: req.params.bookId, status: "published", isAvailable: true });
    if (!book) return res.status(404).json({ message: "Book not found" });
    if (await Purchase.exists({ user: req.user._id, book: book._id, status: "active" })) return res.status(409).json({ message: "Book already purchased" });
    const amount = Math.round(book.totalPrice * 100);
    const order = await razorpay().orders.create({ amount, currency: "INR", receipt: `book_${book._id}_${req.user._id}` });
    await Payment.create({ user: req.user._id, purpose: "book_purchase", book: book._id, amount, razorpayOrderId: order.id });
    res.json({ order: { id: order.id, amount, currency: "INR" }, keyId: env.razorpayKeyId });
  } catch (error) { next(error); }
});

router.post("/webhook", async (req, res, next) => {
  try {
    if (!env.razorpayWebhookSecret) return res.status(503).json({ message: "Webhook secret is not configured" });
    const signature = req.headers["x-razorpay-signature"];
    if (!verifySignature(req.rawBody, signature, env.razorpayWebhookSecret)) return res.status(400).json({ message: "Invalid webhook signature" });
    const event = req.body;
    if (event.event === "payment.failed") {
      await Payment.findOneAndUpdate({ razorpayOrderId: event.payload?.payment?.entity?.order_id }, { status: "failed", failureReason: event.payload?.payment?.entity?.error_description });
    }
    res.json({ received: true });
  } catch (error) { next(error); }
});

router.post("/cashfree/webhook", async (req, res, next) => {
  try {
    if (!env.cashfreeWebhookSecret) return res.status(503).json({ message: "Cashfree webhook secret is not configured" });
    const rawBody = req.rawBody || (Buffer.isBuffer(req.body) ? req.body : null);
    const signature = req.headers["x-webhook-signature"];
    const timestamp = req.headers["x-webhook-timestamp"];
    const version = req.headers["x-webhook-version"];
    if (!isCashfreeWebhookVersionSupported(version)) {
      return res.status(400).json({ message: "Unsupported or missing Cashfree webhook version" });
    }
    if (!verifyCashfreeWebhookSignature(rawBody, signature, timestamp, env.cashfreeWebhookSecret)) {
      return res.status(401).json({ message: "Invalid Cashfree webhook signature" });
    }

    const event = parseCashfreeWebhookPayload(rawBody, req.body);
    if (!event || typeof event !== "object" || Array.isArray(event)) {
      return res.status(400).json({ message: "Invalid Cashfree webhook payload" });
    }
    const details = getCashfreeEntryPayment(event, env.cashfreePlatformLinkId)
      || getCashfreePlatformPayment(event, env.cashfreePlatformLinkId);
    const linkLifecycleEvent = Boolean(
      details?.linkId
      && !details.orderId
      && ["cancelled", "expired"].includes(details.status),
    );
    if (
      details
      && !linkLifecycleEvent
      && ["paid", "pending", "failed", "cancelled"].includes(details.status)
      && (!details.orderId || !details.transactionId)
    ) {
      return res.status(400).json({ message: "Cashfree payment identifiers are missing" });
    }
    const idempotencyHeader = req.headers["x-idempotency-key"] || req.headers["x-idempotency-header"];
    const idempotencyKeyHash = getCashfreeWebhookIdempotencyKey(rawBody, idempotencyHeader, version);
    if (!idempotencyKeyHash) {
      return res.status(400).json({ message: "Cashfree webhook idempotency key is missing or invalid" });
    }

    const now = new Date();
    if (!env.cashfreeWebhookValidated) {
      if (!isCashfreeWebhookTimestampFresh(timestamp, now.getTime())) {
        return res.status(400).json({ message: "Cashfree webhook timestamp is stale or in the future" });
      }
      return res.json({
        received: true,
        processed: false,
        validationOnly: true,
        paymentState: details?.status || "ignored",
      });
    }

    let claim = await recoverCashfreeWebhookReceipt(idempotencyKeyHash, event.type || "unknown", now);
    if (claim?.duplicate) return res.json({ received: true, processed: true, duplicate: true });
    if (claim?.inProgress) return res.status(503).json({ message: "Cashfree webhook delivery is already being processed" });
    if (!claim && !isCashfreeWebhookTimestampFresh(timestamp, now.getTime())) {
      return res.status(400).json({ message: "Cashfree webhook timestamp is stale or in the future" });
    }
    if (!claim) {
      claim = await claimCashfreeWebhookReceipt(idempotencyKeyHash, event.type || "unknown", now);
      if (claim.duplicate) return res.json({ received: true, processed: true, duplicate: true });
      if (claim.inProgress) return res.status(503).json({ message: "Cashfree webhook delivery is already being processed" });
    }

    const receipt = claim.receipt;
    try {
      if (details && !linkLifecycleEvent && ["paid", "pending", "failed", "cancelled"].includes(details.status)) {
        if (details.status === "paid") {
          const verifiedPayment = await verifyCashfreePlatformPayment({
            orderId: details.orderId,
            email: details.customerEmail,
            transactionId: details.transactionId,
          });
          if (!verifiedPayment) {
            throw Object.assign(new Error("Cashfree has not confirmed this payment against the platform link yet"), { status: 503, expose: true });
          }
          const email = z.string().email().safeParse(verifiedPayment.customerEmail);
          const customerEmail = email.success ? email.data.toLowerCase() : undefined;
          const user = customerEmail
            ? await User.findOne({ email: customerEmail, isActive: true, emailVerified: true })
            : null;
          await saveCashfreePayment(verifiedPayment, user);
        } else {
          const email = z.string().email().safeParse(details.customerEmail);
          const customerEmail = email.success ? email.data.toLowerCase() : undefined;
          const user = customerEmail
            ? await User.findOne({ email: customerEmail, isActive: true, emailVerified: true })
            : null;
          await saveCashfreePayment({ ...details, customerEmail }, user);
        }
      }
      await completeCashfreeWebhookReceipt(receipt, details?.status || "ignored");
      return res.json({
        received: true,
        processed: Boolean(details),
        paymentState: details?.status || "ignored",
      });
    } catch (error) {
      await CashfreeWebhookReceipt.deleteOne({ _id: receipt._id, status: "processing" });
      throw error;
    }
  } catch (error) { next(error); }
});

router.get("/history", requireAuth, async (req, res, next) => {
  try { res.json({ payments: await Payment.find({ user: req.user._id }).sort({ createdAt: -1 }) }); }
  catch (error) { next(error); }
});

router.get("/purchases", requireAuth, async (req, res, next) => {
  try { res.json({ purchases: await Purchase.find({ user: req.user._id, status: "active" }).populate("book") }); }
  catch (error) { next(error); }
});

export default router;

