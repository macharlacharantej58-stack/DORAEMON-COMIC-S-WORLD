import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAccess, requireAuth, requireRole } from "../middleware/auth.js";
import { AIConversionJob, Book, ComicPage, PlatformSettings, Purchase, ReadingProgress, StoryBookPage } from "../models/index.js";
import { runConversion } from "../jobs/conversion.js";
import { runStoryBookConversion } from "../jobs/storybook-conversion.js";
import { generateStoryIllustration, runStorybookAssistant } from "../services/ai.js";
import { syncVerifiedCashfreePass } from "../services/platform-access.js";
import { deletePrivatePdf, readPrivatePdf, storePrivatePdf } from "../services/private-pdf-storage.js";
import { hasPdfHeader } from "../services/storybook.js";
import { storeGeneratedImage, uploadImageFile } from "../services/storage.js";
import { isPlatformPassActive } from "../utils/access.js";

const router = Router();
const uploadDir = path.resolve("uploads");
const privatePdfDir = path.resolve("uploads/private-pdfs");
const comicStorage = multer.diskStorage({
    destination: (_, __, callback) => callback(null, uploadDir),
    filename: (_, file, callback) => callback(null, `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});

function createComicUpload(maxFileSizeMb) {
  return multer({
    storage: comicStorage,
    limits: { fileSize: maxFileSizeMb * 1024 * 1024, files: 2 },
    fileFilter: (_, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      const validPdf = file.fieldname === "pdf" && ["application/pdf", "application/octet-stream"].includes(file.mimetype) && extension === ".pdf";
      const validCover = file.fieldname === "cover" && ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype) && [".jpg", ".jpeg", ".png", ".webp"].includes(extension);
      if (!validPdf && !validCover) return callback(Object.assign(new Error("Upload a PDF and an optional JPG, PNG, or WebP cover"), { status: 400 }));
      callback(null, true);
    },
  });
}

async function uploadComicAssets(req, res, next) {
  try {
    const settings = await PlatformSettings.findOne({ key: "platform" });
    const maxFileSizeMb = Math.min(settings?.pdfMaxMb || env.pdfMaxMb, env.pdfMaxMb);
    createComicUpload(maxFileSizeMb).fields([{ name: "pdf", maxCount: 1 }, { name: "cover", maxCount: 1 }])(req, res, (error) => {
      if (error?.code === "LIMIT_FILE_SIZE") {
        return next(Object.assign(new Error(`PDF or cover exceeds the current ${maxFileSizeMb} MB upload limit`), { status: 413 }));
      }
      if (error && !error.status) error.status = 400;
      next(error);
    });
  } catch (error) {
    next(error);
  }
}
const storybookUploadRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "PDF upload limit reached. Try again later." },
});

async function uploadPrivatePdf(req, res, next) {
  try {
    const settings = await PlatformSettings.findOne({ key: "platform" });
    const maxFileSizeMb = Math.min(settings?.pdfMaxMb || env.pdfMaxMb, env.pdfMaxMb);
    const maxPages = Math.min(settings?.pdfMaxPages || env.pdfMaxPages, env.pdfMaxPages);
    req.storybookLimits = { maxFileSizeMb, maxPages };
    const privateUpload = multer({
      storage: multer.diskStorage({
        destination: (_, __, callback) => {
          fs.mkdir(privatePdfDir, { recursive: true }).then(() => callback(null, privatePdfDir)).catch(callback);
        },
        filename: (_, file, callback) => callback(null, `${Date.now()}-${crypto.randomUUID()}.pdf`),
      }),
      limits: { fileSize: maxFileSizeMb * 1024 * 1024, files: 1 },
      fileFilter: (_, file, callback) => {
        const validExtension = path.extname(file.originalname).toLowerCase() === ".pdf";
        const validMimeType = ["application/pdf", "application/octet-stream"].includes(file.mimetype);
        if (!validExtension || !validMimeType) {
          return callback(Object.assign(new Error("Upload a PDF file with a .pdf extension"), { status: 400 }));
        }
        callback(null, true);
      },
    }).single("pdf");
    privateUpload(req, res, (error) => {
      if (error?.code === "LIMIT_FILE_SIZE") {
        return next(Object.assign(new Error(`PDF exceeds the current ${maxFileSizeMb} MB upload limit`), { status: 413 }));
      }
      if (error && !error.status) error.status = 400;
      next(error);
    });
  } catch (error) {
    next(error);
  }
}

function safeStoryBookFilter(req, id) {
  const filter = { _id: id, bookType: "storybook", isPrivate: true };
  if (req.user.role !== "admin") filter.createdBy = req.user._id;
  return filter;
}

function safeDownloadName(filename) {
  return path.basename(filename || "story.pdf").replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");
}

async function removeStoryBook(book) {
  const activeJob = await AIConversionJob.findOne({
    book: book._id,
    status: { $in: ["queued", "extracting", "analyzing", "generating_characters", "generating_panels", "rendering"] },
  });
  if (activeJob) throw Object.assign(new Error("Wait for processing to finish before deleting this book"), { status: 409 });
  await StoryBookPage.deleteMany({ book: book._id });
  await AIConversionJob.deleteMany({ book: book._id });
  await Book.deleteOne({ _id: book._id });
  if (book.sourcePdfStorage === "cloudinary" || book.originalPdfUrl) {
    try {
      await deletePrivatePdf(book);
    } catch (error) {
      if (error.code !== "ENOENT") console.error("Unable to remove private storybook PDF", error);
    }
  }
}

router.get("/storybooks/limits", requireAuth, async (req, res, next) => {
  try {
    req.user = await syncVerifiedCashfreePass(req.user);
    const settings = await PlatformSettings.findOne({ key: "platform" });
    res.json({
      maxFileSizeMb: Math.min(settings?.pdfMaxMb || env.pdfMaxMb, env.pdfMaxMb),
      maxPages: Math.min(settings?.pdfMaxPages || env.pdfMaxPages, env.pdfMaxPages),
      emailVerified: req.user.emailVerified === true,
      accessPaid: req.user.emailVerified === true && isPlatformPassActive(req.user),
      requiresEmailVerification: req.user.emailVerified !== true,
      requiresPlatformAccess: req.user.emailVerified !== true
        || (req.user.role !== "admin" && !isPlatformPassActive(req.user)),
      accessExpiresAt: req.user.accessExpiresAt || null,
    });
  } catch (error) { next(error); }
});

router.get("/storybooks", requireAuth, async (req, res, next) => {
  try {
    const books = await Book.find({ bookType: "storybook", isPrivate: true, createdBy: req.user._id })
      .select("-originalPdfUrl -sourcePdfHash -rightsConfirmed")
      .populate("generationJob", "kind status progress stage error generatedPages inputTokens outputTokens sourceTextLength sourcePdfPages ocrUsed createdAt completedAt")
      .sort({ createdAt: -1 });
    const progress = await ReadingProgress.find({
      user: req.user._id,
      book: { $in: books.map((book) => book._id) },
    }).select("book currentPage totalPages progressPercent lastReadAt");
    const progressByBook = new Map(progress.map((item) => [item.book.toString(), item]));
    res.json({ books: books.map((book) => ({ ...book.toObject(), readingProgress: progressByBook.get(book._id.toString()) || null })) });
  } catch (error) { next(error); }
});

router.post("/storybooks/upload", requireAuth, requireAccess, storybookUploadRateLimit, uploadPrivatePdf, async (req, res, next) => {
  let createdBook;
  let storedPdf;
  try {
    const pdfFile = req.file;
    if (!pdfFile) throw Object.assign(new Error("A valid PDF file is required"), { status: 400 });
    const data = z.object({
      title: z.string().trim().min(2).max(200).optional(),
      author: z.string().trim().max(120).optional().default(""),
      language: z.string().trim().min(2).max(60).default("English"),
      rightsConfirmed: z.literal("true"),
    }).parse(req.body);
    const pdfBuffer = await fs.readFile(pdfFile.path);
    if (!hasPdfHeader(pdfBuffer)) throw Object.assign(new Error("The uploaded file does not contain a valid PDF signature"), { status: 400 });
    storedPdf = await storePrivatePdf(pdfFile.path, req.user._id.toString());
    if (storedPdf.sourcePdfStorage === "cloudinary") await fs.unlink(pdfFile.path);
    const fileTitle = path.parse(pdfFile.originalname).name.replace(/[_-]+/g, " ").trim().slice(0, 200);
    const settings = await PlatformSettings.findOne({ key: "platform" });
    const generationLimit = Math.min(settings?.generationUnitLimit || env.maxGenerationUnits, env.maxGenerationUnits);
    createdBook = await Book.create({
      title: data.title || fileTitle || "Uploaded story",
      bookType: "storybook",
      isPrivate: true,
      description: "Private digital storybook generated from your PDF.",
      author: data.author,
      language: data.language,
      category: "Storybook",
      status: "processing",
      rightsConfirmed: true,
      ...storedPdf,
      sourcePdfName: path.basename(pdfFile.originalname).slice(0, 255),
      sourcePdfSizeBytes: pdfFile.size,
      sourcePdfHash: crypto.createHash("sha256").update(pdfBuffer).digest("hex"),
      createdBy: req.user._id,
    });
    const job = await AIConversionJob.create({
      book: createdBook._id,
      createdBy: req.user._id,
      kind: "storybook",
      generationLimit,
      estimatedUnits: 0,
    });
    createdBook.generationJob = job._id;
    await createdBook.save();
    setImmediate(() => runStoryBookConversion(job._id).catch((error) => console.error("Storybook job execution failed", error)));
    res.status(202).json({
      book: {
        _id: createdBook._id,
        title: createdBook.title,
        sourcePdfName: createdBook.sourcePdfName,
        sourcePdfSizeBytes: createdBook.sourcePdfSizeBytes,
        status: createdBook.status,
        createdAt: createdBook.createdAt,
      },
      job,
      limits: req.storybookLimits,
    });
  } catch (error) {
    if (createdBook) {
      await AIConversionJob.deleteMany({ book: createdBook._id });
      await Book.deleteOne({ _id: createdBook._id });
    }
    if (storedPdf?.sourcePdfStorage === "cloudinary") {
      await deletePrivatePdf(storedPdf).catch((cleanupError) => console.error("Unable to clean up rejected Cloudinary PDF upload", cleanupError));
    }
    if (req.file?.path) await fs.unlink(req.file.path).catch((cleanupError) => console.error("Unable to clean up rejected PDF upload", cleanupError));
    next(error);
  }
});

router.get("/storybooks/admin/all", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const books = await Book.find({ bookType: "storybook", isPrivate: true })
      .select("-originalPdfUrl -sourcePdfHash -rightsConfirmed")
      .populate("createdBy", "name email")
      .populate("generationJob", "kind status progress stage error generatedPages inputTokens outputTokens sourceTextLength sourcePdfPages ocrUsed estimatedUnits createdAt completedAt")
      .sort({ createdAt: -1 })
      .limit(250);
    res.json({ books });
  } catch (error) { next(error); }
});

router.get("/storybooks/:id", requireAuth, async (req, res, next) => {
  try {
    const book = await Book.findOne(safeStoryBookFilter(req, req.params.id))
      .select("-originalPdfUrl -sourcePdfHash -rightsConfirmed")
      .populate("generationJob", "kind status progress stage error generatedPages inputTokens outputTokens sourceTextLength sourcePdfPages ocrUsed createdAt completedAt");
    if (!book) return res.status(404).json({ message: "Storybook not found" });
    const progress = await ReadingProgress.findOne({ user: req.user._id, book: book._id });
    res.json({ book, readingProgress: progress });
  } catch (error) { next(error); }
});

router.get("/storybooks/:id/pages/:pageNumber", requireAuth, async (req, res, next) => {
  try {
    const book = await Book.findOne(safeStoryBookFilter(req, req.params.id)).select("_id");
    if (!book) return res.status(404).json({ message: "Storybook not found" });
    const pageNumber = z.coerce.number().int().min(1).parse(req.params.pageNumber);
    const page = await StoryBookPage.findOne({ book: book._id, pageNumber });
    if (!page) return res.status(404).json({ message: "Storybook page not found" });
    res.json({ page });
  } catch (error) { next(error); }
});

router.get("/storybooks/:id/search", requireAuth, async (req, res, next) => {
  try {
    const book = await Book.findOne(safeStoryBookFilter(req, req.params.id)).select("_id");
    if (!book) return res.status(404).json({ message: "Storybook not found" });
    const query = z.string().trim().min(2).max(100).parse(req.query.q || "");
    const pages = await StoryBookPage.find({
      book: book._id,
      $text: { $search: query },
    }, { score: { $meta: "textScore" } })
      .sort({ score: { $meta: "textScore" } })
      .limit(20)
      .select("pageNumber pageType title content chapterNumber");
    res.json({ results: pages.map((page) => ({ ...page.toObject(), content: page.content.slice(0, 700) })) });
  } catch (error) { next(error); }
});

router.post("/storybooks/:id/assistant", requireAuth, requireAccess, async (req, res, next) => {
  try {
    const book = await Book.findOne(safeStoryBookFilter(req, req.params.id));
    const generationJob = book && await AIConversionJob.findOne({ book: book._id, kind: "storybook" });
    if (!book || generationJob?.status !== "completed") {
      return res.status(404).json({ message: "Completed storybook not found" });
    }
    const data = z.object({
      action: z.enum(["summary", "chapter-summary", "character-explanation", "explain-word", "dialogue-conversion", "translate"]),
      pageNumber: z.coerce.number().int().min(1).optional(),
      chapterNumber: z.coerce.number().int().min(1).optional(),
      characterName: z.string().trim().max(100).optional(),
      word: z.string().trim().min(1).max(100).optional(),
      targetLanguage: z.enum(["English", "Telugu"]).optional(),
    }).parse(req.body);

    if (data.action === "summary") return res.json({ answer: book.summary || book.description || "No summary was generated." });
    if (data.action === "character-explanation") {
      const character = book.storyCharacters.find((item) => item.name.toLowerCase() === data.characterName?.toLowerCase());
      if (!character) return res.status(404).json({ message: "Character not found in this story" });
      return res.json({ answer: [character.description, character.personality, character.role].filter(Boolean).join("\n\n") || "The source does not provide more details about this character." });
    }

    let sourceText;
    let instructions;
    if (data.action === "chapter-summary") {
      const chapter = book.chapters.find((item) => item.number === data.chapterNumber);
      if (!chapter) return res.status(404).json({ message: "Chapter not found" });
      const pages = await StoryBookPage.find({
        book: book._id,
        pageType: "story",
        sourcePageNumber: { $gte: chapter.firstSourcePage, $lte: chapter.lastSourcePage },
      }).sort({ pageNumber: 1 }).select("content");
      sourceText = pages.map((page) => page.content).join("\n\n");
      instructions = "Summarize this chapter in a few clear sentences, preserving its events and meaning.";
    } else {
      const page = await StoryBookPage.findOne({ book: book._id, pageNumber: data.pageNumber, pageType: "story" });
      if (!page) return res.status(404).json({ message: "Story page not found" });
      sourceText = page.content;
      if (data.action === "explain-word") {
        if (!data.word) return res.status(400).json({ message: "A word is required" });
        instructions = `Explain the word "${data.word}" in simple language using only its context in the supplied story.`;
      } else if (data.action === "dialogue-conversion") {
        instructions = "Adapt this exact passage into a short dialogue using only characters explicitly present. Do not add events. Label the result as an adaptation, not original source dialogue.";
      } else {
        instructions = `Translate this passage into ${data.targetLanguage || "English"} while preserving its meaning, sequence, and character names.`;
      }
    }
    const result = await runStorybookAssistant({ instructions, sourceText: sourceText.slice(0, 12000) });
    await AIConversionJob.updateOne({ book: book._id, kind: "storybook" }, { $inc: { inputTokens: result.inputTokens, outputTokens: result.outputTokens } });
    res.json(result);
  } catch (error) { next(error); }
});

router.post("/storybooks/:id/pages/:pageNumber/illustration", requireAuth, requireAccess, async (req, res, next) => {
  try {
    const book = await Book.findOne(safeStoryBookFilter(req, req.params.id));
    if (!book) return res.status(404).json({ message: "Storybook not found" });
    const pageNumber = z.coerce.number().int().min(1).parse(req.params.pageNumber);
    const page = await StoryBookPage.findOne({ book: book._id, pageNumber, pageType: "story" });
    if (!page) return res.status(404).json({ message: "Story page not found" });
    const characterNotes = book.storyCharacters
      .filter((character) => page.content.toLowerCase().includes(character.name.toLowerCase()))
      .map((character) => `${character.name}: ${character.description}`)
      .join("\n");
    const prompt = `Scene based only on this source page:\n${page.content.slice(0, 2500)}\nCharacter consistency notes:\n${characterNotes}`;
    const generatedUrl = await generateStoryIllustration(prompt);
    page.illustrationUrl = await storeGeneratedImage(generatedUrl, book._id.toString(), page.pageNumber);
    await page.save();
    res.json({ illustrationUrl: page.illustrationUrl });
  } catch (error) { next(error); }
});

router.post("/storybooks/:id/retry", requireAuth, requireAccess, async (req, res, next) => {
  try {
    const book = await Book.findOne(safeStoryBookFilter(req, req.params.id))
      .select("+originalPdfUrl +sourcePdfStorage +sourcePdfPublicId sourcePdfName");
    if (!book) return res.status(404).json({ message: "Storybook not found" });
    const job = await AIConversionJob.findOne({ book: book._id, kind: "storybook" });
    if (!job || job.status !== "failed") return res.status(409).json({ message: "Only failed storybook jobs can be retried" });
    if (book.sourcePdfStorage === "cloudinary") {
      await readPrivatePdf(book);
    } else {
      const filePath = path.resolve(book.originalPdfUrl || "");
      if (!filePath.startsWith(`${privatePdfDir}${path.sep}`)) {
        return res.status(404).json({ message: "Original PDF is unavailable" });
      }
      await fs.access(filePath);
    }
    Object.assign(job, { status: "queued", stage: "Queued for retry", progress: 0, error: "", startedAt: null, completedAt: null });
    await job.save();
    book.status = "processing";
    await book.save();
    setImmediate(() => runStoryBookConversion(job._id).catch((error) => console.error("Storybook retry failed", error)));
    res.status(202).json({ job });
  } catch (error) { next(error); }
});

router.get("/storybooks/:id/download", requireAuth, async (req, res, next) => {
  try {
    const book = await Book.findOne(safeStoryBookFilter(req, req.params.id))
      .select("+originalPdfUrl +sourcePdfStorage +sourcePdfPublicId sourcePdfName");
    if (!book) return res.status(404).json({ message: "Storybook not found" });
    if (book.sourcePdfStorage !== "cloudinary") {
      const filePath = path.resolve(book.originalPdfUrl || "");
      if (!filePath.startsWith(`${privatePdfDir}${path.sep}`)) {
        return res.status(404).json({ message: "Original PDF is unavailable" });
      }
      book.originalPdfUrl = filePath;
    }
    const pdfBuffer = await readPrivatePdf(book);
    res.type("application/pdf").attachment(safeDownloadName(book.sourcePdfName)).send(pdfBuffer);
  } catch (error) { next(error); }
});

router.delete("/storybooks/:id", requireAuth, async (req, res, next) => {
  try {
    const book = await Book.findOne(safeStoryBookFilter(req, req.params.id))
      .select("+originalPdfUrl +sourcePdfStorage +sourcePdfPublicId sourcePdfName");
    if (!book) return res.status(404).json({ message: "Storybook not found" });
    await removeStoryBook(book);
    res.json({ deleted: true });
  } catch (error) { next(error); }
});

router.get("/", async (req, res, next) => {
  try {
    const books = await Book.find({ status: "published", isAvailable: true, isPrivate: false }).sort({ createdAt: -1 });
    res.json({ books });
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const book = await Book.findOne({ _id: req.params.id, status: "published", isAvailable: true, isPrivate: false });
    if (!book) return res.status(404).json({ message: "Published book not found" });
    res.json({ book });
  } catch (error) { next(error); }
});

router.post("/upload", requireAuth, requireRole("admin"), uploadComicAssets, async (req, res, next) => {
  let storedPdf;
  let createdBook;
  try {
    const pdfFile = req.files?.pdf?.[0];
    const coverFile = req.files?.cover?.[0];
    if (!pdfFile) throw Object.assign(new Error("A valid PDF file is required"), { status: 400 });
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
    storedPdf = await storePrivatePdf(pdfFile.path, req.user._id.toString());
    if (storedPdf.sourcePdfStorage === "cloudinary") await fs.unlink(pdfFile.path);
    if (coverFile) await fs.unlink(coverFile.path);
    const totalPrice = data.bookPrice + data.platformFee;
    createdBook = await Book.create({ ...data, totalPrice, pageLimit: generationLimit, coverUrl, ...storedPdf, sourcePdfName: pdfFile.originalname, createdBy: req.user._id });
    const job = await AIConversionJob.create({ book: createdBook._id, createdBy: req.user._id, generationLimit, estimatedUnits: generationLimit });
    createdBook.generationJob = job._id;
    await createdBook.save();
    setImmediate(() => runConversion(job._id).catch((error) => console.error("Conversion job failed", error)));
    const responseBook = createdBook.toObject();
    delete responseBook.originalPdfUrl;
    delete responseBook.sourcePdfStorage;
    delete responseBook.sourcePdfPublicId;
    res.status(202).json({ book: responseBook, job });
  } catch (error) {
    if (createdBook) {
      await AIConversionJob.deleteMany({ book: createdBook._id });
      await Book.deleteOne({ _id: createdBook._id });
    }
    if (storedPdf?.sourcePdfStorage === "cloudinary") {
      await deletePrivatePdf(storedPdf).catch((cleanupError) => console.error("Unable to clean up rejected Cloudinary PDF upload", cleanupError));
    }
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
    if (book.bookType === "storybook" || book.isPrivate) return res.status(403).json({ message: "Private reader storybooks cannot be published from the comic marketplace" });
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

router.get("/:id/pages", requireAuth, async (req, res, next) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book || book.status !== "published") return res.status(404).json({ message: "Book not found" });
    const purchased = await Purchase.exists({ user: req.user._id, book: book._id, status: "active" });
    if (!purchased && book.totalPrice > 0) return res.status(403).json({ message: "Purchase required", code: "PURCHASE_REQUIRED" });
    res.json({ pages: await ComicPage.find({ book: book._id }).sort({ pageNumber: 1 }) });
  } catch (error) { next(error); }
});

router.get("/jobs/:id", requireAuth, async (req, res, next) => {
  try {
    const filter = req.user.role === "admin" ? { _id: req.params.id } : { _id: req.params.id, createdBy: req.user._id };
    const job = await AIConversionJob.findOne(filter);
    if (!job) return res.status(404).json({ message: "Job not found" });
    res.json({ job });
  } catch (error) { next(error); }
});

export default router;

