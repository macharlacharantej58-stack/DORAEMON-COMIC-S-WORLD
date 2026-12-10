import { env } from "../config/env.js";

function requireProviderConfiguration() {
  if (env.videoProvider !== "replicate") throw new Error(`Unsupported video provider: ${env.videoProvider}`);
  if (!env.replicateApiToken) throw Object.assign(new Error("REPLICATE_API_TOKEN is not configured"), { status: 503 });
  if (!env.replicateVideoModel) throw Object.assign(new Error("REPLICATE_VIDEO_MODEL is not configured"), { status: 503 });
}

function headers() {
  return {
    Authorization: `Bearer ${env.replicateApiToken}`,
    "Content-Type": "application/json",
    Prefer: "wait=30",
  };
}

export function buildVideoPrompt({ sceneDescription, animationStyle, characterDescription, storyContext }) {
  return [
    "Traditional 2D Japanese anime-inspired cinematic animation.",
    "Clean anime outlines, expressive eyes, natural proportions, hand-drawn comic appearance.",
    "Preserve the exact character appearance, clothing, colors and facial features from the reference.",
    "Natural walking, running, jumping, blinking, mouth movement and character interaction.",
    "Smooth cinematic camera zoom, pan and tracking, anime lighting, background motion and scene continuity.",
    `Animation style: ${animationStyle}.`,
    `Scene: ${sceneDescription}.`,
    characterDescription ? `Character consistency: ${characterDescription}.` : "",
    storyContext ? `Story context: ${storyContext.slice(0, 3000)}.` : "",
    "No 3D toy style, no generic robot characters, no random face changes.",
  ].filter(Boolean).join("\n");
}

export async function createVideoPrediction({ prompt, imageUrl }) {
  requireProviderConfiguration();
  const input = {
    ...env.replicateInputOverrides,
    [env.replicatePromptInputKey]: prompt,
    [env.replicateImageInputKey]: imageUrl,
  };
  const response = await fetch(`https://api.replicate.com/v1/models/${env.replicateVideoModel}/predictions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ input }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail || result.error || "Video provider rejected the request");
  if (!result.id) throw new Error("Video provider did not return a prediction ID");
  return result;
}

export async function getVideoPrediction(predictionId) {
  requireProviderConfiguration();
  const response = await fetch(`https://api.replicate.com/v1/predictions/${predictionId}`, { headers: headers() });
  const result = await response.json();
  if (!response.ok) throw new Error(result.detail || result.error || "Unable to retrieve video generation status");
  return result;
}

export function normalizePrediction(prediction) {
  if (prediction.status === "succeeded") {
    const output = prediction.output;
    const videoUrl = Array.isArray(output) ? output.at(-1) : output;
    if (!videoUrl || typeof videoUrl !== "string") throw new Error("Video provider completed without a video URL");
    return { status: "succeeded", progress: 100, stage: "Video ready", videoUrl };
  }
  if (prediction.status === "failed" || prediction.status === "canceled") {
    return { status: "failed", stage: "Generation failed", error: prediction.error || "Video provider failed" };
  }
  const progress = prediction.status === "starting" ? 15 : prediction.status === "processing" ? 65 : 5;
  return { status: "processing", progress, stage: prediction.status === "processing" ? "Rendering cinematic video" : "Submitting to AI provider" };
}
