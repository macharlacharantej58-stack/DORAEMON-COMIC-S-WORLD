import assert from "node:assert/strict";
import test from "node:test";
import { env } from "../config/env.js";
import { storeGeneratedVideo } from "../services/storage.js";

test("persists Replicate output videos to Cloudinary with a signed server-side upload", async () => {
  const previous = {
    cloudName: env.cloudinaryCloudName,
    apiKey: env.cloudinaryApiKey,
    apiSecret: env.cloudinaryApiSecret,
    storageProvider: env.storageProvider,
    fetch: globalThis.fetch,
  };
  let uploadUrl;
  let uploadBody;
  env.cloudinaryCloudName = "test-cloud";
  env.cloudinaryApiKey = "test-api-key";
  env.cloudinaryApiSecret = "test-api-secret";
  env.storageProvider = "cloudinary";
  globalThis.fetch = async (url, options) => {
    uploadUrl = url;
    uploadBody = options.body;
    return { ok: true, status: 200, json: async () => ({ secure_url: "https://res.cloudinary.com/test-cloud/video/upload/video.mp4" }) };
  };
  try {
    const storedUrl = await storeGeneratedVideo("https://replicate.delivery/video.mp4", "job-id");
    assert.equal(uploadUrl, "https://api.cloudinary.com/v1_1/test-cloud/video/upload");
    assert.equal(uploadBody.get("file"), "https://replicate.delivery/video.mp4");
    assert.equal(uploadBody.get("folder"), "doraemon-comic-world/videos");
    assert.equal(uploadBody.get("public_id"), "video-job-id");
    assert.equal(uploadBody.get("api_key"), "test-api-key");
    assert.notEqual(uploadBody.get("signature"), "test-api-secret");
    assert.equal(storedUrl, "https://res.cloudinary.com/test-cloud/video/upload/video.mp4");
  } finally {
    env.cloudinaryCloudName = previous.cloudName;
    env.cloudinaryApiKey = previous.apiKey;
    env.cloudinaryApiSecret = previous.apiSecret;
    env.storageProvider = previous.storageProvider;
    globalThis.fetch = previous.fetch;
  }
});

test("rejects generated video URLs outside Replicate before uploading them", async () => {
  const previous = {
    cloudName: env.cloudinaryCloudName,
    apiKey: env.cloudinaryApiKey,
    apiSecret: env.cloudinaryApiSecret,
    storageProvider: env.storageProvider,
    fetch: globalThis.fetch,
  };
  env.cloudinaryCloudName = "test-cloud";
  env.cloudinaryApiKey = "test-api-key";
  env.cloudinaryApiSecret = "test-api-secret";
  env.storageProvider = "cloudinary";
  globalThis.fetch = async () => {
    throw new Error("Untrusted URL must not be uploaded");
  };
  try {
    await assert.rejects(storeGeneratedVideo("https://evil.example/video.mp4", "job-id"), /untrusted host/);
  } finally {
    env.cloudinaryCloudName = previous.cloudName;
    env.cloudinaryApiKey = previous.apiKey;
    env.cloudinaryApiSecret = previous.apiSecret;
    env.storageProvider = previous.storageProvider;
    globalThis.fetch = previous.fetch;
  }
});
