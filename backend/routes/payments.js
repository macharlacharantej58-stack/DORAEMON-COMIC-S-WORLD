import { Router } from "express";
import Razorpay from "razorpay";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAccess, requireAuth } from "../middleware/auth.js";
import { Book, Payment, Purchase, User } from "../models/index.js";
import { verifySignature } from "../utils/signature.js";
import { getVerifiedCashfreeEntryPayment, verifyCashfreeWebhookSignature } from "../utils/cashfree.js";

const router = Router();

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
      { user: req.user._id, book: payment.book, payment: payment._id, amount: payment.amount },
      { upsert: true, new: true },
    );
    res.json({ verified: true, payment });
  } catch (error) { next(error); }
});

router.get("/access/status", requireAuth, async (req, res, next) => {
  try {
    if (!req.user.accessPaid) {
      const payment = await Payment.findOne({
        provider: "cashfree",
        purpose: "platform_access",
        status: "paid",
        cashfreeCustomerEmail: req.user.email,
        $or: [{ user: req.user._id }, { user: null }],
      });
      if (payment) {
        payment.user = req.user._id;
        await payment.save();
        req.user.accessPaid = true;
        req.user.accessPaymentId = payment._id;
        await req.user.save();
      }
    }
    res.json({ verified: req.user.accessPaid });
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

router.post("/cashfree/webhook", async (req, res, next) => {
  try {
    if (!env.cashfreeWebhookSecret) return res.status(503).json({ message: "Cashfree webhook secret is not configured" });
    const rawBody = req.body;
    const signature = req.headers["x-webhook-signature"];
    const timestamp = req.headers["x-webhook-timestamp"];
    if (!verifyCashfreeWebhookSignature(rawBody, signature, timestamp, env.cashfreeWebhookSecret)) {
      return res.status(401).json({ message: "Invalid Cashfree webhook signature" });
    }

    let event;
    try {
      event = JSON.parse(rawBody.toString("utf8"));
    } catch {
      return res.status(400).json({ message: "Invalid Cashfree webhook payload" });
    }
    const details = getVerifiedCashfreeEntryPayment(event);
    if (!details) return res.json({ received: true, processed: false });
    if (!details.orderId) return res.status(400).json({ message: "Cashfree order ID is missing" });

    const email = z.string().email().safeParse(details.customerEmail);
    const customerEmail = email.success ? email.data.toLowerCase() : undefined;
    const user = customerEmail ? await User.findOne({ email: customerEmail, isActive: true }) : null;
    const payment = await Payment.findOneAndUpdate(
      { provider: "cashfree", cashfreeTransactionId: details.transactionId },
      {
        $setOnInsert: {
          ...(user ? { user: user._id } : {}),
          provider: "cashfree",
          purpose: "platform_access",
          amount: 100,
          currency: "INR",
          razorpayOrderId: `cashfree_${details.transactionId}`,
          cashfreeOrderId: details.orderId,
          status: "paid",
          verifiedAt: new Date(),
        },
        ...(customerEmail ? { $set: { cashfreeCustomerEmail: customerEmail } } : {}),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    if (user && (!payment.user || payment.user.equals(user._id))) {
      payment.user = user._id;
      await payment.save();
      if (!user.accessPaid) {
        user.accessPaid = true;
        user.accessPaymentId = payment._id;
        await user.save();
      }
    }
    res.json({ received: true, processed: true });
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

