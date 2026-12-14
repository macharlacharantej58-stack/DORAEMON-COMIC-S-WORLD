import { Payment, PlatformSettings, User } from "../models/index.js";
import { getPlatformPassExpiry } from "../utils/access.js";

const DEFAULT_ACCESS_DURATION_DAYS = 365;

export async function getPlatformAccessDurationDays() {
  const settings = await PlatformSettings.findOne({ key: "platform" }).select("platformAccessDurationDays");
  return settings?.platformAccessDurationDays || DEFAULT_ACCESS_DURATION_DAYS;
}

export async function activateVerifiedCashfreePayment(userId, payment) {
  if (
    payment.provider !== "cashfree"
    || payment.purpose !== "platform_access"
    || payment.status !== "paid"
    || payment.amount !== 100
    || payment.currency !== "INR"
    || !payment.cashfreeOrderId
    || !payment.cashfreeTransactionId
    || !payment.verifiedAt
    || !payment.expiresAt
  ) return;
  const user = await User.findOne({ _id: userId, isActive: true });
  if (!user) return;
  if (
    user.accessPaid
    && user.accessPaymentId?.equals(payment._id)
    && user.accessExpiresAt?.getTime() === payment.expiresAt.getTime()
  ) return;
  if (user.accessPaid && !user.accessExpiresAt && !user.accessPaymentId?.equals(payment._id)) return;

  await User.findOneAndUpdate(
    {
      _id: user._id,
      isActive: true,
      $or: [
        { accessPaymentId: payment._id },
        { accessPaid: false },
        { accessExpiresAt: { $lte: payment.expiresAt } },
      ],
    },
    {
      $set: {
        accessPaid: true,
        accessPaymentId: payment._id,
        accessExpiresAt: payment.expiresAt,
      },
    },
  );
}

export async function syncVerifiedCashfreePass(user) {
  if (user.emailVerified !== true) return user;
  const payment = await Payment.findOne({
    provider: "cashfree",
    purpose: "platform_access",
    status: "paid",
    amount: 100,
    currency: "INR",
    verifiedAt: { $type: "date" },
    cashfreeOrderId: { $type: "string", $ne: "" },
    cashfreeTransactionId: { $type: "string", $ne: "" },
    cashfreeCustomerEmail: user.email.toLowerCase(),
    $or: [{ user: user._id }, { user: null }],
  }).sort({ createdAt: -1 });
  if (!payment) return user;

  if (!payment.expiresAt) {
    payment.expiresAt = getPlatformPassExpiry(
      payment.verifiedAt || payment.createdAt || new Date(),
      await getPlatformAccessDurationDays(),
    );
    await payment.save();
  }
  if (payment.user == null) {
    payment.user = user._id;
    await payment.save();
  }
  if (!payment.user.equals(user._id)) return user;

  await activateVerifiedCashfreePayment(user._id, payment);
  return await User.findById(user._id) || user;
}
