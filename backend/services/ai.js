import OpenAI from "openai";
import { env } from "../config/env.js";

function client() {
  if (!env.openaiKey) throw new Error("OPENAI_API_KEY is not configured");
  return new OpenAI({ apiKey: env.openaiKey });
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
  const url = response.data?.[0]?.url;
  if (!url) throw new Error("AI image generation returned no image");
  return url;
}

