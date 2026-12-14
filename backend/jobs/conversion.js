import pdf from "pdf-parse";
import { AIConversionJob, Book, ComicPage, Character } from "../models/index.js";
import { analyzeStory, generatePanelImage } from "../services/ai.js";
import { readPrivatePdf } from "../services/private-pdf-storage.js";
import { storeGeneratedImage } from "../services/storage.js";

async function updateJob(job, values) {
  Object.assign(job, values);
  await job.save();
}

export async function runConversion(jobId) {
  const job = await AIConversionJob.findById(jobId);
  if (!job) return;
  const book = await Book.findById(job.book).select("+originalPdfUrl +sourcePdfStorage +sourcePdfPublicId");
  if (!book) {
    await updateJob(job, { status: "failed", error: "Book not found" });
    return;
  }
  try {
    await updateJob(job, { status: "extracting", stage: "Extracting PDF text", progress: 10, startedAt: new Date() });
    const source = await readPrivatePdf(book);
    const parsed = await pdf(source);
    if (!parsed.text?.trim()) throw new Error("PDF contains no extractable text");
    if (parsed.numpages > 500) throw new Error("PDF exceeds the configured 500-page limit");
    await updateJob(job, { sourceTextLength: parsed.text.length, progress: 30, stage: "Analyzing story" });

    await updateJob(job, { status: "analyzing", progress: 40 });
    const analysis = await analyzeStory(parsed.text, job.generationLimit, book.style);
    const characterRecords = [];
    for (const item of analysis.characters || []) {
      const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const character = await Character.findOneAndUpdate(
        { slug },
        { $setOnInsert: { slug, name: item.name, description: item.description, personality: item.personality || [], abilities: item.abilities || [], licenseStatus: "original" } },
        { upsert: true, new: true },
      );
      characterRecords.push({ name: item.name, id: character._id });
    }

    await updateJob(job, { status: "generating_characters", progress: 55, stage: "Generating character assets" });
    await ComicPage.deleteMany({ book: book._id });
    await updateJob(job, { status: "generating_panels", progress: 65, stage: "Generating comic panels" });
    let generatedPages = 0;
    for (const [index, panel] of analysis.panels.slice(0, job.generationLimit).entries()) {
      const generatedUrl = await generatePanelImage(panel.imagePrompt || `${panel.sceneDescription}. Characters: ${panel.characters?.join(", ") || "original characters"}`);
      const imageUrl = await storeGeneratedImage(generatedUrl, book._id.toString(), generatedPages + 1);
      const ids = (panel.characters || []).map((name) => characterRecords.find((item) => item.name === name)?.id).filter(Boolean);
      await ComicPage.create({
        book: book._id,
        pageNumber: index + 1,
        imageUrl,
        sceneDescription: panel.sceneDescription,
        dialogue: panel.dialogue,
        characterIds: ids,
        background: panel.background,
        metadata: panel,
      });
      generatedPages = index + 1;
      await updateJob(job, { generatedPages, progress: 65 + Math.round((generatedPages / analysis.panels.length) * 25) });
    }

    await updateJob(job, { status: "rendering", progress: 95, stage: "Finalizing comic" });
    book.status = "draft";
    await book.save();
    await updateJob(job, { status: "completed", progress: 100, stage: "Conversion completed", completedAt: new Date(), generatedPages });
  } catch (error) {
    await updateJob(job, { status: "failed", progress: job.progress, stage: "Conversion failed", error: error.message, completedAt: new Date() });
  }
}

