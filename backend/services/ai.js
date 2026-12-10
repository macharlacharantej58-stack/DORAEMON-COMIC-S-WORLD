import OpenAI, { toFile } from "openai";
import { z } from "zod";
import { env } from "../config/env.js";
import { splitTextIntoPages } from "./storybook.js";

function client() {
  if (!env.openaiKey) throw Object.assign(new Error("OPENAI_API_KEY is not configured"), { status: 503 });
  return new OpenAI({ apiKey: env.openaiKey });
}

export function generatedImageSource(response) {
  const image = response.data?.[0];
  if (image?.url) return image.url;
  if (image?.b64_json) return `data:image/png;base64,${image.b64_json}`;
  throw new Error("AI image generation returned no image");
}

const storyAnalysisSchema = z.object({
  summary: z.string().max(3000).default(""),
  sourceLanguage: z.string().max(80).default(""),
  chapters: z.array(z.object({
    title: z.string().max(160),
    summary: z.string().max(3000).default(""),
  })).max(100).default([]),
  characters: z.array(z.object({
    name: z.string().trim().min(1).max(100),
    description: z.string().max(1500).default(""),
    personality: z.string().max(1000).default(""),
    role: z.string().max(1000).default(""),
    dialogues: z.array(z.string().max(500)).max(5).default([]),
  })).max(50).default([]),
});

export async function analyzeStorybook(sourcePages, { maxTokens, onUsage = () => {} } = {}) {
  const openai = client();
  const chunks = [];
  let chunk = "";
  sourcePages.forEach((page, index) => {
    const pageText = `[Source page ${index + 1}]\n${page}`;
    for (const piece of splitTextIntoPages(pageText, 20000)) {
      if (chunk.length + piece.length > 24000 && chunk) {
        chunks.push(chunk);
        chunk = "";
      }
      chunk += `${chunk ? "\n\n" : ""}${piece}`;
    }
  });
  if (chunk) chunks.push(chunk);
  if (!chunks.length) throw new Error("The PDF contains no readable text to analyze");

  const summaries = [];
  let sourceLanguage = "";
  const chapterSummaries = new Map();
  const characterRecords = new Map();
  let inputTokens = 0;
  let outputTokens = 0;
  const sourceText = sourcePages.join("\n");

  for (const [index, sourceChunk] of chunks.entries()) {
    const estimatedInputTokens = Math.ceil(sourceChunk.length / 3.2) + 500;
    if (maxTokens && inputTokens + outputTokens + estimatedInputTokens > maxTokens) {
      throw new Error("The PDF exceeds the administrator-configured AI processing limit. Ask the administrator to adjust the limit before retrying.");
    }
    const response = await openai.responses.create({
      model: env.openaiStorybookModel,
      input: [
        {
          role: "system",
          content: "Analyze this source excerpt for a digital storybook. Return strict JSON with summary, sourceLanguage, chapters, and characters. Identify the source language. Preserve meaning and do not invent people, events, or chapters. Only list chapter headings actually present in the excerpt. Describe characters only using supported facts; use an empty string when a trait is not stated. Dialogue samples must be exact short quotations from the source. Do not rewrite or replace the source story.",
        },
        { role: "user", content: `Excerpt ${index + 1} of ${chunks.length}:\n${sourceChunk}` },
      ],
      text: { format: { type: "json_object" } },
      max_output_tokens: 3000,
    });
    const parsed = storyAnalysisSchema.parse(JSON.parse(response.output_text || "{}"));
    summaries.push(parsed.summary);
    if (!sourceLanguage && parsed.sourceLanguage) sourceLanguage = parsed.sourceLanguage;
    for (const chapter of parsed.chapters) {
      const key = chapter.title.trim().toLowerCase();
      if (key && chapter.summary && !chapterSummaries.has(key)) chapterSummaries.set(key, chapter.summary);
    }
    for (const character of parsed.characters) {
      if (!sourceText.toLocaleLowerCase().includes(character.name.toLocaleLowerCase())) continue;
      const dialogues = character.dialogues.filter((line) => line.trim() && sourceText.includes(line.trim()));
      const existing = characterRecords.get(character.name.toLocaleLowerCase());
      if (existing) {
        existing.dialogues = [...new Set([...existing.dialogues, ...dialogues])].slice(0, 5);
      } else {
        characterRecords.set(character.name.toLocaleLowerCase(), { ...character, dialogues });
      }
    }
    inputTokens += response.usage?.input_tokens || 0;
    outputTokens += response.usage?.output_tokens || 0;
    if (maxTokens && inputTokens + outputTokens > maxTokens) {
      throw new Error("The AI provider used more tokens than the configured processing allowance. Ask the administrator to adjust the limit before retrying.");
    }
    await onUsage({ inputTokens, outputTokens, completedChunks: index + 1, totalChunks: chunks.length });
  }

  return {
    summary: summaries.filter(Boolean).join("\n\n").slice(0, 12000),
    sourceLanguage,
    chapters: [...chapterSummaries].map(([title, summary]) => ({ title, summary })),
    characters: [...characterRecords.values()].slice(0, 50),
    inputTokens,
    outputTokens,
  };
}

export async function extractPdfWithOcr(buffer, filename) {
  const openai = client();
  const file = await openai.files.create({
    file: await toFile(buffer, filename, { type: "application/pdf" }),
    purpose: "user_data",
  });
  try {
    const response = await openai.responses.create({
      model: env.openaiOcrModel,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: "Transcribe all readable text from this PDF in page order. Preserve the wording, headings, paragraph order, and dialogue. Do not summarize, embellish, or correct the story. Put a form-feed character between pages when possible." },
          { type: "input_file", file_id: file.id },
        ],
      }],
      max_output_tokens: 12000,
    });
    if (response.status === "incomplete" || response.incomplete_details) {
      throw new Error("OCR transcription was incomplete. Reduce the PDF page count or split it into smaller files, then retry.");
    }
    const text = response.output_text?.trim();
    if (!text) throw new Error("OCR returned no readable text");
    return { text, inputTokens: response.usage?.input_tokens || 0, outputTokens: response.usage?.output_tokens || 0 };
  } finally {
    try {
      await openai.files.delete(file.id);
    } catch (error) {
      console.error("Unable to delete temporary OCR file from the AI provider", error);
    }
  }
}

export async function runStorybookAssistant({ instructions, sourceText }) {
  const response = await client().responses.create({
    model: env.openaiStorybookModel,
    input: [
      { role: "system", content: `${instructions}\nThe supplied story text is authoritative. Do not modify the stored book. If the source does not establish a fact, say so plainly.` },
      { role: "user", content: sourceText },
    ],
    max_output_tokens: 1800,
  });
  if (!response.output_text?.trim()) throw new Error("The AI provider returned an empty answer");
  return {
    answer: response.output_text.trim(),
    inputTokens: response.usage?.input_tokens || 0,
    outputTokens: response.usage?.output_tokens || 0,
  };
}

export async function generateStoryIllustration(prompt) {
  const response = await client().images.generate({
    model: env.openaiImageModel,
    prompt: `Create one original, family-friendly story illustration based only on the supplied scene and character descriptions. Keep character details consistent with the written references, do not add unmentioned characters, do not copy copyrighted characters, logos, or existing artwork. ${prompt}`,
    size: "1024x1024",
  });
  return generatedImageSource(response);
}

export async function analyzeStory(text, limit, style = "traditional 2D anime-inspired") {
  const response = await client().responses.create({
    model: env.openaiModel,
    input: [
      { role: "system", content: `Analyze the story and return strict JSON. Identify characters, locations, scenes, dialogue, emotions, and events. Create a ${style} comic script with no more than the requested panel count. Preserve character appearance, clothing, face, proportions and colors across every panel. Use clean anime outlines, expressive eyes, natural proportions and hand-drawn comic composition. Do not invent copyrighted dialogue or change established character designs.` },
      { role: "user", content: `Panel limit: ${limit}\n\nStory:\n${text.slice(0, 120000)}` },
    ],
    text: { format: { type: "json_object" } },
  });
  const content = response.output_text;
  const parsed = JSON.parse(content);
  if (!Array.isArray(parsed.panels) || parsed.panels.length === 0) throw new Error("AI returned no comic panels");
  return parsed;
}

export async function generatePanelImage(prompt) {
  const response = await client().images.generate({
    model: env.openaiImageModel,
    prompt: `Original comic artwork, safe and family friendly, no copyrighted characters or logos. ${prompt}`,
    size: "1024x1024",
  });
  return generatedImageSource(response);
}

