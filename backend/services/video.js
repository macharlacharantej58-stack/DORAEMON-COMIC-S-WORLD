import { env } from "../config/env.js";

function requireProviderConfiguration() {
  if (env.videoProvider !== "replicate") throw Object.assign(new Error(`Unsupported video provider: ${env.videoProvider}`), { status: 503, expose: true });
  if (!env.replicateApiToken) throw Object.assign(new Error("REPLICATE_API_TOKEN is not configured"), { status: 503, expose: true });
  if (!env.replicateVideoModel) throw Object.assign(new Error("REPLICATE_VIDEO_MODEL is not configured"), { status: 503, expose: true });
  if (!/^[^/]+\/[^/]+$/.test(env.replicateVideoModel)) {
    throw Object.assign(new Error("REPLICATE_VIDEO_MODEL must use the owner/model format"), { status: 503, expose: true });
  }
  if (env.replicateVideoModel === "minimax/video-01-live") {
    if (env.replicateImageInputKey !== "first_frame_image" || env.replicatePromptInputKey !== "prompt") {
      throw Object.assign(new Error("minimax/video-01-live requires the prompt and first_frame_image input keys"), { status: 503, expose: true });
    }
    const unsupportedInputs = Object.keys(env.replicateInputOverrides).filter((key) => key !== "prompt_optimizer");
    if (unsupportedInputs.length) {
      throw Object.assign(new Error(`Unsupported minimax/video-01-live input override(s): ${unsupportedInputs.join(", ")}`), { status: 503, expose: true });
    }
  }
}

export function validateVideoImageUrl(imageUrl) {
  let url;
  try {
    url = new URL(imageUrl);
  } catch {
    throw Object.assign(new Error("Video generation requires a publicly reachable HTTPS image URL. Configure Cloudinary storage and credentials."), { status: 503, expose: true });
  }
  if (url.protocol !== "https:") {
    throw Object.assign(new Error("Video generation requires a publicly reachable HTTPS image URL. Configure Cloudinary storage and credentials."), { status: 503, expose: true });
  }
}

function headers() {
  return {
    Authorization: `Bearer ${env.replicateApiToken}`,
    "Content-Type": "application/json",
    Prefer: "wait=30",
  };
}

export function buildVideoPrompt({ sceneDescription, animationStyle, characterDescription, characterReferences, storyContext }) {
  return [
    "Traditional 2D Japanese anime-inspired cinematic animation.",
    "Clean anime outlines, expressive eyes, natural proportions, hand-drawn comic appearance.",
    "Preserve the exact character appearance, clothing, colors and facial features from the reference.",
    "Natural walking, running, jumping, blinking, mouth movement and character interaction.",
    "Smooth cinematic camera zoom, pan and tracking, anime lighting, background motion and scene continuity.",
    `Animation style: ${animationStyle}.`,
    `Scene: ${sceneDescription}.`,
    characterDescription ? `Character consistency: ${characterDescription}.` : "",
    characterReferences ? `Additional character consistency instructions: ${characterReferences}.` : "",
    storyContext ? `Story context: ${storyContext.slice(0, 3000)}.` : "",
    "No 3D toy style, no generic robot characters, no random face changes.",
  ].filter(Boolean).join("\n");
}

export async function createVideoPrediction({ prompt, imageUrl }) {
  requireProviderConfiguration();
  validateVideoImageUrl(imageUrl);
  const input = {
    ...env.replicateInputOverrides,
    [env.replicatePromptInputKey]: prompt,
    [env.replicateImageInputKey]: imageUrl,
  };
  let response;
  try {
    response = await fetch(`https://api.replicate.com/v1/models/${env.replicateVideoModel}/predictions`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ input }),
    });
  } catch (error) {
    throw Object.assign(new Error(`Unable to connect to the Replicate video API: ${error.message}`), { status: 502, expose: true });
  }
  const result = await readProviderResponse(response);
  if (!result.id) throw Object.assign(new Error("Replicate did not return a prediction ID"), { status: 502, expose: true });
  return result;
}

export async function getVideoPrediction(predictionId) {
  requireProviderConfiguration();
  let response;
  try {
    response = await fetch(`https://api.replicate.com/v1/predictions/${predictionId}`, { headers: headers() });
  } catch (error) {
    throw Object.assign(new Error(`Unable to connect to the Replicate video API: ${error.message}`), { status: 502, expose: true });
  }
  return readProviderResponse(response);
}

async function readProviderResponse(response) {
  let result;
  try {
    result = await response.json();
  } catch {
    throw Object.assign(new Error(`Replicate returned an invalid response (HTTP ${response.status})`), { status: 502, expose: true });
  }
  if (!response.ok) {
    const detail = Array.isArray(result?.detail)
      ? result.detail.map((item) => [Array.isArray(item?.loc) ? item.loc.join(".") : "", item?.msg].filter(Boolean).join(": ")).filter(Boolean).join("; ")
      : typeof result?.detail === "string" ? result.detail : typeof result?.error === "string" ? result.error : "";
    throw Object.assign(new Error(detail || `Replicate rejected the request (HTTP ${response.status})`), { status: 502, expose: true });
  }
  if (!result || typeof result !== "object") {
    throw Object.assign(new Error("Replicate returned an invalid response"), { status: 502, expose: true });
  }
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
