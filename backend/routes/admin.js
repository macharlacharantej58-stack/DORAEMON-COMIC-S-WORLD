import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAuth, requireRole, signToken } from "../middleware/auth.js";
import { AIConversionJob, Book, Payment, PlatformSettings, Purchase, User, VideoGenerationJob } from "../models/index.js";

const router = Router();

router.post("/setup", async (req, res, next) => {
  try {
    const data = z.object({
      setupToken: z.string(),
      name: z.string().trim().min(2),
      email: z.string().email(),
      password: z.string().min(12),
    }).parse(req.body);
    if (data.setupToken !== env.adminSetupToken) return res.status(403).json({ message: "Invalid setup token" });
    if (await User.exists({ role: "admin" })) return res.status(409).json({ message: "An administrator already exists" });
    const admin = await User.create({ name: data.name, email: data.email.toLowerCase(), passwordHash: await bcrypt.hash(data.password, 12), role: "admin", accessPaid: true });
    res.status(201).json({ token: signToken(admin), user: { id: admin._id, name: admin.name, email: admin.email, role: admin.role } });
  } catch (error) { next(error); }
});

router.use(requireAuth, requireRole("admin"));

router.get("/dashboard", async (req, res, next) => {
  try {
    const [users, activeUsers, comics, storybooks, jobs, videos, paidPayments, revenue, aiUsage] = await Promise.all([
      User.countDocuments({ role: "user" }),
      User.countDocuments({ role: "user", isActive: true }),
      Book.countDocuments(),
      Book.countDocuments({ bookType: "storybook", isPrivate: true }),
      AIConversionJob.countDocuments(),
      VideoGenerationJob.countDocuments(),
      Payment.countDocuments({ status: "paid" }),
      Payment.aggregate([{ $match: { status: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      AIConversionJob.aggregate([{ $group: { _id: null, inputTokens: { $sum: "$inputTokens" }, outputTokens: { $sum: "$outputTokens" } } }]),
    ]);
    const completed = await AIConversionJob.countDocuments({ status: "completed" });
    const pending = await AIConversionJob.countDocuments({ status: { $in: ["queued", "extracting", "analyzing", "generating_characters", "generating_panels", "rendering"] } });
    res.json({
      stats: { users, activeUsers, comics, storybooks, jobs, videos, completed, pending, paidPayments, revenue: revenue[0]?.total || 0 },
      aiUsage: aiUsage[0] || { inputTokens: 0, outputTokens: 0 },
      recentJobs: await AIConversionJob.find().sort({ createdAt: -1 }).limit(8).populate("book", "title").populate("createdBy", "name email"),
      recentVideos: await VideoGenerationJob.find().sort({ createdAt: -1 }).limit(8).populate("user", "name email"),
    });
  } catch (error) { next(error); }
});

router.get("/users", async (req, res, next) => {
  try { res.json({ users: await User.find({ role: "user" }).sort({ createdAt: -1 }).select("-passwordHash") }); }
  catch (error) { next(error); }
});

router.patch("/users/:id", async (req, res, next) => {
  try {
    const data = z.object({ isActive: z.boolean().optional(), accessPaid: z.boolean().optional() }).parse(req.body);
    const user = await User.findOneAndUpdate({ _id: req.params.id, role: "user" }, data, { new: true });
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (error) { next(error); }
});

router.get("/payments", async (req, res, next) => {
  try { res.json({ payments: await Payment.find().sort({ createdAt: -1 }).populate("user", "name email").populate("book", "title") }); }
  catch (error) { next(error); }
});

router.get("/settings", async (req, res, next) => {
  try {
    const settings = await PlatformSettings.findOne({ key: "platform" });
    res.json({
      settings,
      limits: { maxPdfMb: env.pdfMaxMb, maxPdfPages: env.pdfMaxPages },
    });
  }
  catch (error) { next(error); }
});

router.put("/settings", async (req, res, next) => {
  try {
    const data = z.object({
      platformAccessFee: z.number().int().min(1).max(100000).optional(),
      platformAccessDurationDays: z.number().int().min(1).max(3650),
      generationUnitLimit: z.number().int().min(1).max(90000),
      generationUnitMeaning: z.string().trim().min(3),
      pdfMaxMb: z.number().int().min(1).max(env.pdfMaxMb),
      pdfMaxPages: z.number().int().min(1).max(env.pdfMaxPages),
      allowRegistration: z.boolean(),
    }).parse(req.body);
    const settings = await PlatformSettings.findOneAndUpdate({ key: "platform" }, { ...data, platformAccessFee: 100 }, { upsert: true, new: true });
    res.json({ settings });
  } catch (error) { next(error); }
});

router.get("/purchases", async (req, res, next) => {
  try { res.json({ purchases: await Purchase.find().populate("user", "name email").populate("book", "title bookPrice totalPrice").sort({ createdAt: -1 }) }); }
  catch (error) { next(error); }
});

router.post("/purchases", async (req, res, next) => {
  try {
    const data = z.object({
      userId: z.string().regex(/^[a-f\d]{24}$/i),
      bookId: z.string().regex(/^[a-f\d]{24}$/i),
    }).parse(req.body);
    const [user, book] = await Promise.all([
      User.findOne({ _id: data.userId, role: "user", isActive: true }),
      Book.findOne({ _id: data.bookId, bookType: "comic", isPrivate: false, status: "published", isAvailable: true }),
    ]);
    if (!user) return res.status(404).json({ message: "Active user not found" });
    if (!book) return res.status(404).json({ message: "Available published comic not found" });

    const existing = await Purchase.findOne({ user: user._id, book: book._id });
    if (existing?.status === "active") return res.status(409).json({ message: "User already has access to this book" });

    let purchase;
    if (existing) {
      existing.status = "active";
      existing.source = "admin";
      existing.payment = undefined;
      existing.amount = 0;
      purchase = await existing.save();
    } else {
      purchase = await Purchase.create({ user: user._id, book: book._id, amount: 0, source: "admin" });
    }
    res.status(201).json({ purchase });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "User already has access to this book" });
    next(error);
  }
});

router.delete("/purchases/:id", async (req, res, next) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ message: "Invalid purchase ID" });
    const purchase = await Purchase.findOneAndUpdate(
      { _id: req.params.id, status: "active" },
      { status: "revoked" },
      { new: true },
    );
    if (!purchase) {
      if (!await Purchase.exists({ _id: req.params.id })) return res.status(404).json({ message: "Purchase not found" });
      return res.status(409).json({ message: "Purchase is not active" });
    }
    res.json({ purchase });
  } catch (error) { next(error); }
});

export default router;

