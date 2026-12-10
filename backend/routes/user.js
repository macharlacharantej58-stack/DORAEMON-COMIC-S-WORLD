import { Router } from "express";
import { z } from "zod";
import { requireAccess, requireAuth } from "../middleware/auth.js";
import { Bookmark, Favorite, ReadingProgress } from "../models/index.js";

const router = Router();
router.use(requireAuth, requireAccess);

router.get("/dashboard", async (req, res, next) => {
  try {
    const [favorites, progress] = await Promise.all([
      Favorite.find({ user: req.user._id }).populate("book").sort({ createdAt: -1 }).limit(12),
      ReadingProgress.find({ user: req.user._id }).populate("book").sort({ lastReadAt: -1 }).limit(12),
    ]);
    res.json({ favorites, progress });
  } catch (error) { next(error); }
});

router.put("/progress/:bookId", async (req, res, next) => {
  try {
    const data = z.object({ currentPage: z.number().int().min(1), totalPages: z.number().int().min(1) }).parse(req.body);
    const progress = await ReadingProgress.findOneAndUpdate(
      { user: req.user._id, book: req.params.bookId },
      { ...data, progressPercent: Math.min(100, Math.round((data.currentPage / data.totalPages) * 100)), lastReadAt: new Date() },
      { upsert: true, new: true },
    );
    res.json({ progress });
  } catch (error) { next(error); }
});

router.post("/favorites/:bookId", async (req, res, next) => {
  try {
    await Favorite.findOneAndUpdate({ user: req.user._id, book: req.params.bookId }, {}, { upsert: true });
    res.status(201).json({ saved: true });
  } catch (error) { next(error); }
});

router.delete("/favorites/:bookId", async (req, res, next) => {
  try { await Favorite.deleteOne({ user: req.user._id, book: req.params.bookId }); res.json({ saved: false }); }
  catch (error) { next(error); }
});

router.post("/bookmarks/:bookId", async (req, res, next) => {
  try {
    const data = z.object({ pageNumber: z.number().int().min(1), note: z.string().max(500).optional() }).parse(req.body);
    const bookmark = await Bookmark.findOneAndUpdate({ user: req.user._id, book: req.params.bookId, pageNumber: data.pageNumber }, data, { upsert: true, new: true });
    res.status(201).json({ bookmark });
  } catch (error) { next(error); }
});

export default router;

