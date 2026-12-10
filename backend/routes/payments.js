import { Router } from "express";
import Razorpay from "razorpay";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAccess, requireAuth } from "../middleware/auth.js";
import { Book, Payment, PlatformSettings, Purchase, User } from "../models/index.js";
import { verifySignature } from "../utils/signature.js";

const router = Router();

function razorpay() {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) throw Object.assign(new Error("Razorpay is not configured"), { status: 503 });
  return new Razorpay({ key_id: env.razorpayKeyId, key_secret: env.razorpayKeySecret });
}

router.post("/access/order", requireAuth, async (req, res, next) => {
  try {
    if (req.user.accessPaid) return res.status(409).json({ message: "Platform access is already active" });
    const settings = await PlatformSettings.findOne({ key: "platform" });
    const amount = settings?.platformAccessFee || 100;
    const existing = await Payment.findOne({ user: req.user._id, purpose: "platform_access", status: "created" });
    if (existing) return res.json({ order: { id: existing.razorpayOrderId, amount, currency: "INR" }, keyId: env.razorpayKeyId });
    const order = await razorpay().orders.create({ amount, currency: "INR", receipt: `access_${req.user._id}` });
    await Payment.create({ user: req.user._id, purpose: "platform_access", amount, razorpayOrderId: order.id });
    res.json({ order: { id: order.id, amount, currency: "INR" }, keyId: env.razorpayKeyId });
  } catch (error) { next(error); }
});

router.post("/verify", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() }).parse(req.body);
    const payment = await Payment.findOne({ razorpayOrderId: data.razorpay_order_id, user: req.user._id });
    if (!payment) return res.status(404).json({ message: "Payment order not found" });
    if (payment.status === "paid") return res.json({ verified: true, payment });
    const valid = verifySignature(`${data.razorpay_order_id}|${data.razorpay_payment_id}`, data.razorpay_signature, env.razorpayKeySecret);
    if (!valid) return res.status(400).json({ message: "Payment signature verification failed" });
    payment.status = "paid";
    payment.razorpayPaymentId = data.razorpay_payment_id;
    payment.razorpaySignature = data.razorpay_signature;
    payment.verifiedAt = new Date();
    await payment.save();
    if (payment.purpose === "platform_access") {
      req.user.accessPaid = true;
      req.user.accessPaymentId = payment._id;
      await req.user.save();
    } else {
      await Purchase.findOneAndUpdate({ user: req.user._id, book: payment.book }, { user: req.user._id, book: payment.book, payment: payment._id, amount: payment.amount }, { upsert: true, new: true });
    }
    res.json({ verified: true, payment });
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

router.post("/book/:bookId/order", requireAuth, requireAccess, async (req, res, next) => {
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

router.get("/history", requireAuth, async (req, res, next) => {
  try { res.json({ payments: await Payment.find({ user: req.user._id }).sort({ createdAt: -1 }) }); }
  catch (error) { next(error); }
});

router.get("/purchases", requireAuth, requireAccess, async (req, res, next) => {
  try { res.json({ purchases: await Purchase.find({ user: req.user._id, status: "active" }).populate("book") }); }
  catch (error) { next(error); }
});

export default router;

