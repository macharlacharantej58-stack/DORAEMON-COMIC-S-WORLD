import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAccess, requireAuth, requireRole } from "../middleware/auth.js";
import { AIConversionJob, Book, ComicPage, PlatformSettings, Purchase } from "../models/index.js";
import { runConversion } from "../jobs/conversion.js";

const router = Router();
const uploadDir = path.resolve("uploads");
const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, callback) => callback(null, uploadDir),
    filename: (_, file, callback) => callback(null, `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: env.pdfMaxMb * 1024 * 1024 },
  fileFilter: (_, file, callback) => callback(null, file.mimetype === "application/pdf" && path.extname(file.originalname).toLowerCase() === ".pdf"),
});

router.get("/", async (req, res, next) => {
  try {
    const books = await Book.find({ status: "published", isAvailable: true }).sort({ createdAt: -1 });
    res.json({ books });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const book = await Book.findOne({ _id: req.params.id, status: "published", isAvailable: true });
    if (!book) return res.status(404).json({ message: "Published book not found" });
    res.json({ book });
  } catch (error) { next(error); }
});

router.post("/upload", requireAuth, requireRole("admin"), upload.single("pdf"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: "A valid PDF file is required" });
    const data = z.object({
      title: z.string().trim().min(2),
      description: z.string().trim().max(3000).default(""),
      author: z.string().trim().min(2),
      category: z.string().trim().min(2),
      language: z.string().trim().min(2),
      style: z.string().trim().min(2),
      pageLimit: z.coerce.number().int().min(1).max(90),
    }).parse(req.body);
    const settings = await PlatformSettings.findOne({ key: "platform" });
    const generationLimit = Math.min(data.pageLimit, settings?.generationUnitLimit || env.maxGenerationUnits);
    const book = await Book.create({ ...data, pageLimit: generationLimit, originalPdfUrl: req.file.path, sourcePdfName: req.file.originalname, createdBy: req.user._id });
    const job = await AIConversionJob.create({ book: book._id, createdBy: req.user._id, generationLimit, estimatedUnits: generationLimit });
    book.generationJob = job._id;
    await book.save();
    setImmediate(() => runConversion(job._id).catch((error) => console.error("Conversion job failed", error)));
    res.status(202).json({ book, job });
  } catch (error) {
    if (req.file) await fs.unlink(req.file.path).catch(() => {});
    next(error);
  }
});

router.get("/admin/all", requireAuth, requireRole("admin"), async (req, res, next) => {
  try { res.json({ books: await Book.find().sort({ createdAt: -1 }).populate("generationJob") }); }
  catch (error) { next(error); }
});

router.patch("/admin/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const data = z.object({
      title: z.string().trim().min(2).optional(),
      description: z.string().trim().max(3000).optional(),
      bookPrice: z.number().min(0).optional(),
      platformFee: z.number().min(0).optional(),
      discount: z.number().min(0).max(100).optional(),
      isAvailable: z.boolean().optional(),
      status: z.enum(["draft", "processing", "published", "archived"]).optional(),
    }).parse(req.body);
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Book not found" });
    Object.assign(book, data);
    const discounted = Math.round((book.bookPrice + book.platformFee) * (1 - book.discount / 100));
    book.totalPrice = Math.max(0, discounted);
    if (data.status === "published" && await AIConversionJob.countDocuments({ book: book._id, status: { $ne: "completed" } })) {
      return res.status(409).json({ message: "A completed conversion is required before publishing" });
    }
    await book.save();
    res.json({ book });
  } catch (error) { next(error); }
});

router.get("/:id/pages", requireAuth, requireAccess, async (req, res, next) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book || book.status !== "published") return res.status(404).json({ message: "Book not found" });
    const purchased = await Purchase.exists({ user: req.user._id, book: book._id, status: "active" });
    if (!purchased && book.totalPrice > 0) return res.status(403).json({ message: "Purchase required", code: "PURCHASE_REQUIRED" });
    res.json({ pages: await ComicPage.find({ book: book._id }).sort({ pageNumber: 1 }) });
  } catch (error) { next(error); }
});

router.get("/jobs/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const job = await AIConversionJob.findById(req.params.id);
    if (!job) return res.status(404).json({ message: "Job not found" });
    res.json({ job });
  } catch (error) { next(error); }
});

export default router;

