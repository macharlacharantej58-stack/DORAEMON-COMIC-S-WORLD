import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { Bookmark, Book, Favorite, ReadingProgress, StoryBookPage } from "../models/index.js";

const router = Router();
router.use(requireAuth);

async function assertPrivateStoryBookAccess(req, res, bookId) {
  if (!/^[a-f\d]{24}$/i.test(bookId)) {
    res.status(400).json({ message: "Invalid book ID" });
    return false;
  }
  const book = await Book.findOne({ _id: bookId, bookType: "storybook", isPrivate: true }).select("createdBy");
  if (book && req.user.role !== "admin" && book.createdBy.toString() !== req.user._id.toString()) {
    res.status(404).json({ message: "Storybook not found" });
    return false;
  }
  return true;
}

router.get("/dashboard", async (req, res, next) => {
  try {
    const bookMatch = req.user.role === "admin"
      ? { $or: [{ isPrivate: { $ne: true }, status: "published", isAvailable: true }, { bookType: "storybook", isPrivate: true }] }
      : {
          $or: [
            { isPrivate: { $ne: true }, status: "published", isAvailable: true },
            { bookType: "storybook", isPrivate: true, createdBy: req.user._id },
          ],
        };
    const [favorites, progress] = await Promise.all([
      Favorite.find({ user: req.user._id }).populate({ path: "book", match: bookMatch, select: "-originalPdfUrl -sourcePdfStorage -sourcePdfPublicId -sourcePdfHash -rightsConfirmed" }).sort({ createdAt: -1 }).limit(12),
      ReadingProgress.find({ user: req.user._id }).populate({ path: "book", match: bookMatch, select: "-originalPdfUrl -sourcePdfStorage -sourcePdfPublicId -sourcePdfHash -rightsConfirmed" }).sort({ lastReadAt: -1 }).limit(12),
    ]);
    res.json({
      favorites: favorites.filter((item) => item.book),
      progress: progress.filter((item) => item.book),
    });
  } catch (error) { next(error); }
});

router.put("/progress/:bookId", async (req, res, next) => {
  try {
    if (!await assertPrivateStoryBookAccess(req, res, req.params.bookId)) return;
    const data = z.object({ currentPage: z.number().int().min(1), totalPages: z.number().int().min(1) }).parse(req.body);
    const privateBook = await Book.findOne({ _id: req.params.bookId, bookType: "storybook", isPrivate: true }).select("_id");
    if (privateBook) {
      const actualPages = await StoryBookPage.countDocuments({ book: privateBook._id });
      if (!actualPages || data.totalPages !== actualPages || data.currentPage > actualPages) {
        return res.status(400).json({ message: "Reading progress does not match the storybook pages" });
      }
    }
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
    if (!await assertPrivateStoryBookAccess(req, res, req.params.bookId)) return;
    await Favorite.findOneAndUpdate({ user: req.user._id, book: req.params.bookId }, {}, { upsert: true });
    res.status(201).json({ saved: true });
  } catch (error) { next(error); }
});

router.delete("/favorites/:bookId", async (req, res, next) => {
  try {
    if (!await assertPrivateStoryBookAccess(req, res, req.params.bookId)) return;
    await Favorite.deleteOne({ user: req.user._id, book: req.params.bookId });
    res.json({ saved: false });
  }
  catch (error) { next(error); }
});

router.post("/bookmarks/:bookId", async (req, res, next) => {
  try {
    if (!await assertPrivateStoryBookAccess(req, res, req.params.bookId)) return;
    const data = z.object({ pageNumber: z.number().int().min(1), note: z.string().max(500).optional() }).parse(req.body);
    const privateBook = await Book.findOne({ _id: req.params.bookId, bookType: "storybook", isPrivate: true }).select("_id");
    if (privateBook && !await StoryBookPage.exists({ book: privateBook._id, pageNumber: data.pageNumber })) {
      return res.status(400).json({ message: "Bookmark page does not exist in this storybook" });
    }
    const bookmark = await Bookmark.findOneAndUpdate({ user: req.user._id, book: req.params.bookId, pageNumber: data.pageNumber }, data, { upsert: true, new: true });
    res.status(201).json({ bookmark });
  } catch (error) { next(error); }
});

router.get("/bookmarks/:bookId", async (req, res, next) => {
  try {
    if (!await assertPrivateStoryBookAccess(req, res, req.params.bookId)) return;
    const bookmarks = await Bookmark.find({ user: req.user._id, book: req.params.bookId }).sort({ pageNumber: 1 });
    res.json({ bookmarks });
  } catch (error) { next(error); }
});

router.delete("/bookmarks/:bookId/:pageNumber", async (req, res, next) => {
  try {
    if (!await assertPrivateStoryBookAccess(req, res, req.params.bookId)) return;
    const pageNumber = z.coerce.number().int().min(1).parse(req.params.pageNumber);
    await Bookmark.deleteOne({ user: req.user._id, book: req.params.bookId, pageNumber });
    res.json({ saved: false });
  } catch (error) { next(error); }
});

export default router;

