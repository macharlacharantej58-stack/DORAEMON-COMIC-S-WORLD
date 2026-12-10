import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { Character } from "../models/index.js";

const router = Router();
const modelDirectory = path.resolve("uploads/models");
const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, callback) => callback(null, modelDirectory),
    filename: (_, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${Date.now()}-${crypto.randomUUID()}${extension}`);
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const validModel = (file.mimetype === "model/gltf-binary" || file.mimetype === "model/gltf+json" || file.mimetype === "application/octet-stream") && [".glb", ".gltf"].includes(extension);
    const validImage = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype) && [".jpg", ".jpeg", ".png", ".webp"].includes(extension);
    const valid = validModel || validImage;
    callback(null, valid);
  },
}).fields([{ name: "model", maxCount: 1 }, { name: "referenceImage", maxCount: 1 }]);

router.get("/", async (req, res, next) => {
  try { res.json({ characters: await Character.find().sort({ name: 1 }) }); }
  catch (error) { next(error); }
});

router.post("/admin", requireAuth, requireRole("admin"), upload, async (req, res, next) => {
  try {
    const modelFile = req.files?.model?.[0];
    const referenceFile = req.files?.referenceImage?.[0];
    if (!modelFile && !referenceFile) return res.status(400).json({ message: "A GLB/GLTF model or reference image is required" });
    const data = z.object({
      slug: z.string().trim().regex(/^[a-z0-9-]+$/),
      name: z.string().trim().min(2).max(80),
      description: z.string().trim().max(2000).default(""),
      personality: z.string().trim().optional(),
      abilities: z.string().trim().optional(),
      clothing: z.string().trim().optional(),
      facialFeatures: z.string().trim().optional(),
      voiceSettings: z.string().trim().optional(),
      licenseStatus: z.enum(["licensed", "original"]),
      sourceName: z.string().trim().min(2).max(120),
      sourceUrl: z.string().url(),
      licenseNote: z.string().trim().min(3).max(1000),
      animations: z.string().trim().optional(),
    }).parse(req.body);
    const character = await Character.findOneAndUpdate(
      { slug: data.slug },
      {
        $set: {
          name: data.name,
          description: data.description,
          personality: data.personality ? data.personality.split(",").map((item) => item.trim()).filter(Boolean) : [],
          abilities: data.abilities ? data.abilities.split(",").map((item) => item.trim()).filter(Boolean) : [],
          clothing: data.clothing ? data.clothing.split(",").map((item) => item.trim()).filter(Boolean) : [],
          facialFeatures: data.facialFeatures ? data.facialFeatures.split(",").map((item) => item.trim()).filter(Boolean) : [],
          voiceSettings: data.voiceSettings ? JSON.parse(data.voiceSettings) : {},
          ...(modelFile ? { modelUrl: `/uploads/models/${modelFile.filename}` } : {}),
          ...(referenceFile ? { imageUrl: `/uploads/models/${referenceFile.filename}` } : {}),
          sourceName: data.sourceName,
          sourceUrl: data.sourceUrl,
          licenseNote: data.licenseNote,
          licenseStatus: data.licenseStatus,
          animations: data.animations ? data.animations.split(",").map((item) => item.trim()).filter(Boolean) : ["idle"],
        },
      },
      { upsert: true, new: true, runValidators: true },
    );
    res.status(201).json({ character });
  } catch (error) {
    await Promise.all(Object.values(req.files || {}).flat().map((file) => fs.unlink(file.path).catch(() => {})));
    next(error);
  }
});

router.get("/:slug", async (req, res, next) => {
  try {
    const character = await Character.findOne({ slug: req.params.slug });
    if (!character) return res.status(404).json({ message: "Character not found" });
    res.json({ character });
  } catch (error) { next(error); }
});

export default router;

