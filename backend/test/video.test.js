import assert from "node:assert/strict";
import test from "node:test";
import { buildVideoPrompt, normalizePrediction } from "../services/video.js";

test("builds a 2D anime consistency prompt", () => {
  const prompt = buildVideoPrompt({
    sceneDescription: "Walk through a colorful city",
    animationStyle: "anime-cinematic",
    characterDescription: "Nobu: yellow shirt, expressive eyes",
  });
  assert.match(prompt, /Traditional 2D Japanese anime-inspired cinematic animation/);
  assert.match(prompt, /Preserve the exact character appearance/);
  assert.match(prompt, /No 3D toy style/);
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
