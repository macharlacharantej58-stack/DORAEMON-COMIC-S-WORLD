import assert from "node:assert/strict";
import test from "node:test";
import { buildVideoPrompt, createVideoPrediction, normalizePrediction, validateVideoImageUrl } from "../services/video.js";
import { env } from "../config/env.js";

test("builds a 2D anime consistency prompt", () => {
  const prompt = buildVideoPrompt({
    sceneDescription: "Walk through a colorful city",
    animationStyle: "anime-cinematic",
    characterDescription: "Nobu: yellow shirt, expressive eyes",
    characterReferences: "Keep the red scarf visible throughout.",
  });
  assert.match(prompt, /Traditional 2D Japanese anime-inspired cinematic animation/);
  assert.match(prompt, /Preserve the exact character appearance/);
  assert.match(prompt, /Keep the red scarf visible throughout/);
  assert.match(prompt, /No 3D toy style/);
});

test("requires a public HTTPS source image before contacting the provider", () => {
  assert.doesNotThrow(() => validateVideoImageUrl("https://images.example/reference.png"));
  assert.throws(() => validateVideoImageUrl("/uploads/covers/reference.png"), /publicly reachable HTTPS/);
});

test("surfaces Replicate API errors instead of hiding the provider response", async () => {
  const previous = {
    token: env.replicateApiToken,
    model: env.replicateVideoModel,
    fetch: globalThis.fetch,
  };
  env.replicateApiToken = "test-token";
  env.replicateVideoModel = "owner/model";
  globalThis.fetch = async () => ({
    ok: false,
    status: 422,
    json: async () => ({ detail: "Input image is not supported" }),
  });
  try {
    await assert.rejects(
      createVideoPrediction({ prompt: "Test scene", imageUrl: "https://images.example/reference.png" }),
      (error) => error.status === 502 && error.expose && error.message === "Input image is not supported",
    );
  } finally {
    env.replicateApiToken = previous.token;
    env.replicateVideoModel = previous.model;
    globalThis.fetch = previous.fetch;
  }
});

test("sends the official Hailuo Live image-to-video schema", async () => {
  const previous = {
    token: env.replicateApiToken,
    model: env.replicateVideoModel,
    imageKey: env.replicateImageInputKey,
    promptKey: env.replicatePromptInputKey,
    overrides: env.replicateInputOverrides,
    fetch: globalThis.fetch,
  };
  let requestUrl;
  let requestOptions;
  env.replicateApiToken = "test-token";
  env.replicateVideoModel = "minimax/video-01-live";
  env.replicateImageInputKey = "first_frame_image";
  env.replicatePromptInputKey = "prompt";
  env.replicateInputOverrides = { prompt_optimizer: true };
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return { ok: true, status: 201, json: async () => ({ id: "prediction-id", status: "starting" }) };
  };
  try {
    await createVideoPrediction({ prompt: "Animate this scene", imageUrl: "https://images.example/reference.png" });
    assert.equal(requestUrl, "https://api.replicate.com/v1/models/minimax/video-01-live/predictions");
    assert.deepEqual(JSON.parse(requestOptions.body), {
      input: {
        prompt_optimizer: true,
        prompt: "Animate this scene",
        first_frame_image: "https://images.example/reference.png",
      },
    });
    assert.equal(requestOptions.headers.Authorization, "Bearer test-token");
  } finally {
    env.replicateApiToken = previous.token;
    env.replicateVideoModel = previous.model;
    env.replicateImageInputKey = previous.imageKey;
    env.replicatePromptInputKey = previous.promptKey;
    env.replicateInputOverrides = previous.overrides;
    globalThis.fetch = previous.fetch;
  }
});

test("normalizes provider completion without fabricating output", () => {
  assert.deepEqual(normalizePrediction({ status: "succeeded", output: "https://example.com/video.mp4" }), {
    status: "succeeded",
    progress: 100,
    stage: "Video ready",
    videoUrl: "https://example.com/video.mp4",
  });
  assert.throws(() => normalizePrediction({ status: "succeeded", output: null }), /without a video URL/);
});
