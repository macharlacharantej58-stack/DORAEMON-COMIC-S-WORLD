import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { PlatformSettings, User } from "../models/index.js";
import { sendMail } from "../services/mail.js";
import { syncVerifiedCashfreePass } from "../services/platform-access.js";
import { isPlatformPassActive } from "../utils/access.js";

const router = Router();
const credentials = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(72).optional(),
});

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified === true,
    avatarUrl: user.avatarUrl,
    role: user.role,
    accessPaid: user.emailVerified === true && isPlatformPassActive(user),
    accessExpiresAt: user.accessExpiresAt,
    isActive: user.isActive,
  };
}

async function sendEmailVerification(user) {
  const token = crypto.randomBytes(32).toString("hex");
  user.emailVerificationTokenHash = crypto.createHash("sha256").update(token).digest("hex");
  user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save();
  const clientUrl = env.clientUrl.split(",")[0].trim().replace(/\/+$/, "");
  const verificationUrl = `${clientUrl}/verify-email?token=${encodeURIComponent(token)}`;
  return sendMail(
    user.email,
    "Verify your Doraemon Comic & World email",
    `Verify your email within 24 hours: ${verificationUrl}`,
  );
}

router.post("/register", async (req, res, next) => {
  try {
    const data = credentials.extend({ name: z.string().trim().min(2).max(80), password: z.string().min(8).max(72) }).parse(req.body);
    const settings = await PlatformSettings.findOne({ key: "platform" });
    if (settings && !settings.allowRegistration) return res.status(403).json({ message: "New account registration is currently disabled" });
    if (await User.exists({ email: data.email })) return res.status(409).json({ message: "An account with this email already exists" });
    const user = await User.create({ name: data.name, email: data.email, passwordHash: await bcrypt.hash(data.password, 12), role: "user" });
    const verificationEmailSent = await sendEmailVerification(user);
    res.status(201).json({
      token: signToken(user),
      user: publicUser(user),
      verificationEmailSent,
      message: verificationEmailSent
        ? "Account created. Verify your email to recover Cashfree payments."
        : "Account created, but email delivery is unavailable. Configure SMTP and resend the verification email.",
    });
  } catch (error) { next(error); }
});

router.post("/login", async (req, res, next) => {
  try {
    const data = credentials.omit({ name: true }).extend({ password: z.string().min(1) }).parse(req.body);
    const user = await User.findOne({ email: data.email }).select("+passwordHash");
    if (!user || !(await user.comparePassword(data.password))) return res.status(401).json({ message: "Invalid email or password" });
    if (!user.isActive) return res.status(403).json({ message: "Account is disabled" });
    user.loginHistory.unshift({ ip: req.ip, userAgent: req.get("user-agent") });
    user.loginHistory = user.loginHistory.slice(0, 20);
    await user.save();
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (error) { next(error); }
});

router.post("/google", async (req, res, next) => {
  try {
    if (!env.googleClientId) return res.status(503).json({ message: "Google OAuth is not configured" });
    const idToken = z.string().min(1).parse(req.body.idToken);
    const ticket = await new OAuth2Client(env.googleClientId).verifyIdToken({ idToken, audience: env.googleClientId });
    const payload = ticket.getPayload();
    if (!payload?.email || !payload.email_verified) return res.status(401).json({ message: "Google account email is not verified" });
    let user = await User.findOne({ googleId: payload.sub });
    if (!user) {
      user = await User.findOne({ email: payload.email.toLowerCase() });
      if (user?.googleId && user.googleId !== payload.sub) {
        return res.status(409).json({ message: "This account is linked to a different Google identity" });
      }
      if (!user) {
        user = await User.create({
          name: payload.name || payload.email.split("@")[0],
          email: payload.email.toLowerCase(),
          googleId: payload.sub,
          avatarUrl: payload.picture,
          role: "user",
        });
      } else {
        user.googleId = payload.sub;
        user.emailVerified = true;
        if (!user.avatarUrl && payload.picture) user.avatarUrl = payload.picture;
        await user.save();
      }
    }
    if (!user.emailVerified) {
      user.emailVerified = true;
      user.emailVerificationTokenHash = undefined;
      user.emailVerificationExpires = undefined;
      await user.save();
    }
    if (!user.isActive) return res.status(403).json({ message: "Account is disabled" });
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (error) { next(error); }
});

router.post("/verify-email", async (req, res, next) => {
  try {
    const { token } = z.object({ token: z.string().regex(/^[a-f\d]{64}$/i) }).parse(req.body);
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpires: { $gt: new Date() },
      isActive: true,
    }).select("+emailVerificationTokenHash +emailVerificationExpires");
    if (!user) return res.status(400).json({ message: "Verification link is invalid or expired. Sign in and request a new one." });

    user.emailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpires = undefined;
    await user.save();
    const updatedUser = await syncVerifiedCashfreePass(user);
    res.json({ verified: true, user: publicUser(updatedUser) });
  } catch (error) { next(error); }
});

router.post("/email-verification/resend", requireAuth, async (req, res, next) => {
  try {
    if (req.user.emailVerified) return res.status(409).json({ message: "This account email is already verified" });
    const sent = await sendEmailVerification(req.user);
    if (!sent) return res.status(503).json({ message: "Email delivery is unavailable. Configure SMTP and try again." });
    res.json({ sent: true, message: "A new verification link has been sent to your account email." });
  } catch (error) { next(error); }
});

router.post("/forgot-password", async (req, res, next) => {
  try {
    const { email } = credentials.omit({ name: true, password: true }).parse(req.body);
    const user = await User.findOne({ email }).select("+resetPasswordTokenHash +resetPasswordExpires");
    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      user.resetPasswordTokenHash = crypto.createHash("sha256").update(token).digest("hex");
      user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();
      await sendMail(email, "Reset your password", `Use this reset token within 30 minutes: ${token}`);
    }
    res.json({ message: "If an account exists, password reset instructions have been sent" });
  } catch (error) { next(error); }
});

router.post("/reset-password", async (req, res, next) => {
  try {
    const data = z.object({ token: z.string().min(20), password: z.string().min(8).max(72) }).parse(req.body);
    const hash = crypto.createHash("sha256").update(data.token).digest("hex");
    const user = await User.findOne({ resetPasswordTokenHash: hash, resetPasswordExpires: { $gt: new Date() } }).select("+resetPasswordTokenHash +resetPasswordExpires");
    if (!user) return res.status(400).json({ message: "Reset token is invalid or expired" });
    user.passwordHash = await bcrypt.hash(data.password, 12);
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    res.json({ message: "Password reset successfully" });
  } catch (error) { next(error); }
});

router.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
router.get("/login-history", requireAuth, (req, res) => res.json({ history: req.user.loginHistory }));

router.patch("/profile", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({ name: z.string().trim().min(2).max(80).optional(), avatarUrl: z.string().url().optional() }).parse(req.body);
    Object.assign(req.user, data);
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  } catch (error) { next(error); }
});

export default router;

