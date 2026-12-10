import assert from "node:assert/strict";
import test from "node:test";
import { generatedImageSource } from "../services/ai.js";

test("accepts URL and base64 image responses from the configured image provider", () => {
  assert.equal(generatedImageSource({ data: [{ url: "https://images.example/story.png" }] }), "https://images.example/story.png");
  assert.equal(generatedImageSource({ data: [{ b64_json: "aGVsbG8=" }] }), "data:image/png;base64,aGVsbG8=");
});

test("rejects an image response without actual image data", () => {
  assert.throws(() => generatedImageSource({ data: [] }), /returned no image/);
});
