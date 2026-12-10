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
import { uploadImageFile } from "../services/storage.js";

const router = Router();
const uploadDir = path.resolve("uploads");
const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, callback) => callback(null, uploadDir),
    filename: (_, file, callback) => callback(null, `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: env.pdfMaxMb * 1024 * 1024 },
  fileFilter: (_, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const validPdf = file.fieldname === "pdf" && file.mimetype === "application/pdf" && extension === ".pdf";
    const validCover = file.fieldname === "cover" && ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype) && [".jpg", ".jpeg", ".png", ".webp"].includes(extension);
    callback(null, validPdf || validCover);
  },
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

router.post("/upload", requireAuth, requireRole("admin"), upload.fields([{ name: "pdf", maxCount: 1 }, { name: "cover", maxCount: 1 }]), async (req, res, next) => {
  try {
    const pdfFile = req.files?.pdf?.[0];
    const coverFile = req.files?.cover?.[0];
    if (!pdfFile) return res.status(400).json({ message: "A valid PDF file is required" });
    const data = z.object({
      title: z.string().trim().min(2),
      description: z.string().trim().max(3000).default(""),
      author: z.string().trim().min(2),
      category: z.string().trim().min(2),
      language: z.string().trim().min(2),
      style: z.string().trim().min(2),
      pageLimit: z.coerce.number().int().min(1).max(90),
      bookPrice: z.coerce.number().int().min(0).default(0),
      platformFee: z.coerce.number().int().min(0).default(0),
    }).parse(req.body);
    const settings = await PlatformSettings.findOne({ key: "platform" });
    const generationLimit = Math.min(data.pageLimit, settings?.generationUnitLimit || env.maxGenerationUnits);
    const coverUrl = coverFile ? await uploadImageFile(coverFile, "doraemon-comic-world/covers") : undefined;
    const totalPrice = data.bookPrice + data.platformFee;
    const book = await Book.create({ ...data, totalPrice, pageLimit: generationLimit, coverUrl, originalPdfUrl: pdfFile.path, sourcePdfName: pdfFile.originalname, createdBy: req.user._id });
    const job = await AIConversionJob.create({ book: book._id, createdBy: req.user._id, generationLimit, estimatedUnits: generationLimit });
    book.generationJob = job._id;
    await book.save();
    setImmediate(() => runConversion(job._id).catch((error) => console.error("Conversion job failed", error)));
    res.status(202).json({ book, job });
  } catch (error) {
    await Promise.all(Object.values(req.files || {}).flat().map((file) => fs.unlink(file.path).catch(() => {})));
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
      featured: z.boolean().optional(),
      trending: z.boolean().optional(),
      popular: z.boolean().optional(),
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

router.get("/admin/:id/preview", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Book not found" });
    const pages = await ComicPage.find({ book: book._id }).sort({ pageNumber: 1 });
    res.json({ book, pages });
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

