import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { Router } from "express";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import multer from "multer";
import pdf from "pdf-parse";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAccess, requireAuth, requireRole } from "../middleware/auth.js";
import { Character, VideoGenerationJob } from "../models/index.js";
import { storeGeneratedVideo, uploadImageFile } from "../services/storage.js";
import { buildVideoPrompt, createVideoPrediction, getVideoPrediction, normalizePrediction, validateVideoImageUrl } from "../services/video.js";

const router = Router();
const uploadDirectory = path.resolve("uploads/video");
const subtitleDirectory = path.resolve("uploads/subtitles");
const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, callback) => fs.mkdir(uploadDirectory, { recursive: true }).then(() => callback(null, uploadDirectory), callback),
    filename: (_, file, callback) => callback(null, `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const validImage = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype) && [".jpg", ".jpeg", ".png", ".webp"].includes(extension);
    const validPdf = file.mimetype === "application/pdf" && extension === ".pdf";
    const validSubtitle = extension === ".vtt";
    callback(null, validImage || validPdf || validSubtitle);
  },
});

async function cleanup(files) {
  await Promise.all((files || []).map((file) => fs.unlink(file.path).catch(() => {})));
}

async function applyPrediction(job, prediction) {
  const normalized = normalizePrediction(prediction);
  if (normalized.status === "succeeded") {
    normalized.videoUrl = await storeGeneratedVideo(normalized.videoUrl, job._id.toString());
    job.completedAt = new Date();
  } else if (normalized.status === "failed") {
    job.completedAt = new Date();
  }
  Object.assign(job, normalized);
}

router.post("/generate", requireAuth, requireAccess, upload.fields([
  { name: "characterImage", maxCount: 1 },
  { name: "comicPage", maxCount: 1 },
  { name: "storyPdf", maxCount: 1 },
  { name: "subtitles", maxCount: 1 },
]), async (req, res, next) => {
  const files = Object.values(req.files || {}).flat();
  let job;
  try {
    const characterFile = req.files?.characterImage?.[0];
    if (!characterFile) return res.status(400).json({ message: "A character reference image is required" });
    const data = z.object({
      title: z.string().trim().min(2).max(120),
      sceneDescription: z.string().trim().min(10).max(3000),
      characterReferences: z.string().trim().max(3000).optional().default(""),
      animationStyle: z.enum(["anime-cinematic", "anime-action", "anime-emotional", "comic-motion"]),
      characterIds: z.string().optional(),
      imageRightsConfirmed: z.literal("true"),
    }).parse(req.body);
    const characterIds = data.characterIds ? JSON.parse(data.characterIds) : [];
    const characters = await Character.find({ _id: { $in: characterIds } });
    const characterDescription = characters.map((character) => `${character.name}: ${character.description || ""}; clothing: ${(character.clothing || []).join(", ")}; features: ${(character.facialFeatures || []).join(", ")}`).join("\n");
    const characterImageUrl = await uploadImageFile(characterFile, "doraemon-comic-world/character-references");
    validateVideoImageUrl(characterImageUrl);
    const comicPageUrl = req.files?.comicPage?.[0] ? await uploadImageFile(req.files.comicPage[0], "doraemon-comic-world/comic-pages") : undefined;
    let storyContext = "";
    if (req.files?.storyPdf?.[0]) {
      const parsed = await pdf(await fs.readFile(req.files.storyPdf[0].path));
      storyContext = parsed.text.slice(0, 12000);
    }
    const prompt = buildVideoPrompt({ sceneDescription: data.sceneDescription, animationStyle: data.animationStyle, characterDescription, characterReferences: data.characterReferences, storyContext });
    let subtitlesUrl;
    if (req.files?.subtitles?.[0]) {
      await fs.mkdir(subtitleDirectory, { recursive: true });
      const subtitleFile = req.files.subtitles[0];
      const subtitleName = `${Date.now()}-${crypto.randomUUID()}.vtt`;
      await fs.rename(subtitleFile.path, path.join(subtitleDirectory, subtitleName));
      subtitlesUrl = `/uploads/subtitles/${subtitleName}`;
    }
    job = await VideoGenerationJob.create({
      user: req.user._id,
      title: data.title,
      sceneDescription: data.sceneDescription,
      animationStyle: data.animationStyle,
      characterImageUrl,
      comicPageUrl,
      sourcePdfUrl: req.files?.storyPdf?.[0]?.path,
      sourcePdfName: req.files?.storyPdf?.[0]?.originalname,
      subtitlesUrl,
      characterReferences: characters.map((character) => character._id),
      provider: env.videoProvider,
      providerModel: env.replicateVideoModel,
      prompt,
      status: "processing",
      stage: "Submitting to AI provider",
      progress: 5,
      startedAt: new Date(),
    });
    const prediction = await createVideoPrediction({ prompt, imageUrl: characterImageUrl });
    job.providerPredictionId = prediction.id;
    await applyPrediction(job, prediction);
    await job.save();
    res.status(202).json({ job });
  } catch (error) {
    if (job) {
      job.status = "failed";
      job.stage = "Generation failed";
      job.error = error.message;
      job.completedAt = new Date();
      await job.save().catch(() => {});
    }
    next(error);
  } finally {
    await cleanup(files.filter((file) => file.fieldname !== "subtitles"));
  }
});

router.get("/", requireAuth, requireAccess, async (req, res, next) => {
  try {
    const filter = req.user.role === "admin" ? {} : { user: req.user._id };
    res.json({ jobs: await VideoGenerationJob.find(filter).sort({ createdAt: -1 }).limit(50) });
  } catch (error) { next(error); }
});

router.get("/:id", requireAuth, requireAccess, async (req, res, next) => {
  try {
    const filter = req.user.role === "admin" ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
    const job = await VideoGenerationJob.findOne(filter);
    if (!job) return res.status(404).json({ message: "Video generation job not found" });
    if (job.providerPredictionId && ["queued", "processing"].includes(job.status)) {
      const prediction = await getVideoPrediction(job.providerPredictionId);
      await applyPrediction(job, prediction);
      await job.save();
    }
    res.json({ job });
  } catch (error) { next(error); }
});

router.get("/:id/download", requireAuth, requireAccess, async (req, res, next) => {
  try {
    const filter = req.user.role === "admin" ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
    const job = await VideoGenerationJob.findOne(filter);
    if (!job?.videoUrl) return res.status(404).json({ message: "Generated video not found" });

    const videoUrl = new URL(job.videoUrl);
    const cloudinaryHost = videoUrl.hostname === "res.cloudinary.com"
      && videoUrl.pathname.startsWith(`/${env.cloudinaryCloudName}/video/upload/`);
    const replicateHost = videoUrl.hostname === "replicate.delivery" || videoUrl.hostname.endsWith(".replicate.delivery");
    if (videoUrl.protocol !== "https:" || (!cloudinaryHost && !replicateHost)) {
      return res.status(502).json({ message: "Generated video is stored at an unsupported location" });
    }

    let response;
    try {
      response = await fetch(videoUrl);
    } catch (error) {
      throw Object.assign(new Error(`Unable to retrieve the generated video: ${error.message}`), { status: 502, expose: true });
    }
    if (!response.ok || !response.body) {
      throw Object.assign(new Error(`Video download failed (HTTP ${response.status})`), { status: 502, expose: true });
    }
    const filename = `${job.title.replace(/[^\w.-]+/g, "-").replace(/^-|-$/g, "").slice(0, 100) || "video"}.mp4`;
    res.setHeader("Content-Type", response.headers.get("content-type")?.startsWith("video/") ? response.headers.get("content-type") : "video/mp4");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "private, no-store");
    const contentLength = response.headers.get("content-length");
    if (contentLength) res.setHeader("Content-Length", contentLength);
    await pipeline(Readable.fromWeb(response.body), res);
  } catch (error) { next(error); }
});

router.delete("/:id", requireAuth, requireAccess, async (req, res, next) => {
  try {
    const filter = req.user.role === "admin" ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
    const job = await VideoGenerationJob.findOneAndUpdate(filter, { status: "cancelled", stage: "Cancelled", completedAt: new Date() }, { new: true });
    if (!job) return res.status(404).json({ message: "Video generation job not found" });
    res.json({ job });
  } catch (error) { next(error); }
});

export default router;
