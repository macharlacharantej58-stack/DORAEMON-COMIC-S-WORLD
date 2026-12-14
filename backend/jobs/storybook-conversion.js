import { AIConversionJob, Book, PlatformSettings, StoryBookPage } from "../models/index.js";
import { analyzeStorybook, extractPdfWithOcr } from "../services/ai.js";
import { readPrivatePdf } from "../services/private-pdf-storage.js";
import {
  buildStoryBookPages,
  detectStoryChapters,
  extractPdfPages,
  hasPdfHeader,
  splitTextIntoPages,
} from "../services/storybook.js";

function splitOcrPages(text) {
  const formFeedPages = text.split("\f").map((page) => page.trim()).filter(Boolean);
  if (formFeedPages.length > 1) return formFeedPages;
  return splitTextIntoPages(text, 5000);
}

function matchChapterSummaries(chapters, summaries, overallSummary) {
  const byTitle = new Map(summaries.map(({ title, summary }) => [title.trim().toLowerCase(), summary]));
  return chapters.map((chapter) => ({
    ...chapter,
    summary: byTitle.get(chapter.title.trim().toLowerCase()) || (chapters.length === 1 ? overallSummary : ""),
  }));
}

async function updateJob(job, values) {
  Object.assign(job, values);
  await job.save();
}

export async function runStoryBookConversion(jobId) {
  const job = await AIConversionJob.findOne({ _id: jobId, kind: "storybook" });
  if (!job) return;
  const book = await Book.findOne({ _id: job.book, bookType: "storybook" })
    .select("+originalPdfUrl +sourcePdfStorage +sourcePdfPublicId");
  if (!book) {
    await updateJob(job, { status: "failed", error: "Storybook record not found", completedAt: new Date() });
    return;
  }

  try {
    await updateJob(job, {
      status: "extracting",
      stage: "Reading the PDF",
      progress: 10,
      startedAt: new Date(),
      error: "",
    });

    const pdfBuffer = await readPrivatePdf(book);
    if (!hasPdfHeader(pdfBuffer)) throw new Error("The uploaded file is not a valid PDF");
    const extracted = await extractPdfPages(pdfBuffer);
    const settings = await PlatformSettings.findOne({ key: "platform" });
    const maximumPages = Math.min(settings?.pdfMaxPages || 500, Number(process.env.PDF_MAX_PAGES || 500));
    if (extracted.pageCount > maximumPages) {
      throw new Error(`This PDF has ${extracted.pageCount} pages; the current limit is ${maximumPages}`);
    }

    let sourcePages = extracted.pages;
    let ocrUsed = false;
    let ocrInputTokens = 0;
    let ocrOutputTokens = 0;
    const textPageCount = sourcePages.filter((page) => page.trim()).length;
    const needsOcr = textPageCount === 0 || textPageCount < Math.ceil(extracted.pageCount / 2);
    if (needsOcr) {
      await updateJob(job, { progress: 20, stage: "Running OCR for scanned pages" });
      const ocr = await extractPdfWithOcr(pdfBuffer, book.sourcePdfName || "uploaded-story.pdf");
      sourcePages = splitOcrPages(ocr.text);
      ocrInputTokens = ocr.inputTokens;
      ocrOutputTokens = ocr.outputTokens;
      ocrUsed = true;
    }

    const sourceText = sourcePages.join("\n");
    if (!sourceText.trim()) throw new Error("No readable story text was found in the PDF");
    const estimatedUnits = Math.ceil(sourceText.length / 3.2);
    if (estimatedUnits + ocrInputTokens + ocrOutputTokens > job.generationLimit) {
      throw new Error("The PDF exceeds the administrator-configured AI processing limit. Ask the administrator to adjust the limit before retrying.");
    }

    await updateJob(job, {
      status: "analyzing",
      stage: "Identifying chapters and characters",
      progress: 35,
      sourceTextLength: sourceText.length,
      sourcePdfPages: extracted.pageCount,
      estimatedUnits,
      ocrUsed,
      inputTokens: ocrInputTokens,
      outputTokens: ocrOutputTokens,
    });

    const analysis = await analyzeStorybook(sourcePages, {
      maxTokens: Math.max(1, job.generationLimit - ocrInputTokens - ocrOutputTokens),
      onUsage: async (usage) => {
        await updateJob(job, {
          progress: 35 + Math.round((usage.completedChunks / usage.totalChunks) * 35),
          inputTokens: ocrInputTokens + usage.inputTokens,
          outputTokens: ocrOutputTokens + usage.outputTokens,
          stage: `Analyzing story (${usage.completedChunks}/${usage.totalChunks})`,
        });
      },
    });

    const chapters = matchChapterSummaries(
      detectStoryChapters(sourcePages),
      analysis.chapters,
      analysis.summary,
    );
    const metadata = buildStoryBookPages({
      title: book.title,
      author: book.author || extracted.info?.Author || "",
      sourcePages,
      chapters,
      characters: analysis.characters,
    });

    await updateJob(job, { status: "rendering", progress: 80, stage: "Building digital book pages" });
    await StoryBookPage.deleteMany({ book: book._id });
    await StoryBookPage.insertMany(metadata.pages.map((page) => ({ ...page, book: book._id })));
    book.author = book.author || extracted.info?.Author || "";
    if (book.language === "Auto detect" && analysis.sourceLanguage) book.language = analysis.sourceLanguage;
    book.description = analysis.summary;
    book.summary = analysis.summary;
    book.chapters = metadata.chapters;
    book.storyCharacters = analysis.characters;
    book.sourcePdfPageCount = extracted.pageCount;
    book.status = "draft";
    await book.save();
    await updateJob(job, {
      status: "completed",
      progress: 100,
      stage: "Digital storybook ready",
      generatedPages: metadata.pages.length,
      inputTokens: ocrInputTokens + analysis.inputTokens,
      outputTokens: ocrOutputTokens + analysis.outputTokens,
      completedAt: new Date(),
    });
  } catch (error) {
    console.error("Storybook generation failed", error);
    book.status = "draft";
    await book.save();
    await updateJob(job, {
      status: "failed",
      stage: "Storybook generation failed",
      error: (error.message || "Storybook generation failed").slice(0, 1000),
      completedAt: new Date(),
    });
  }
}
