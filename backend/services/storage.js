import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";

export async function storeGeneratedImage(sourceUrl, bookId, pageNumber) {
  const dataUri = typeof sourceUrl === "string"
    ? sourceUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/)
    : null;
  if (env.storageProvider === "cloudinary") {
    if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
      throw new Error("Cloudinary storage credentials are not configured");
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `doraemon-comic-world/books/${bookId}`;
    const signature = crypto.createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${env.cloudinaryApiSecret}`).digest("hex");
    const body = new FormData();
    body.append("file", sourceUrl);
    body.append("api_key", env.cloudinaryApiKey);
    body.append("timestamp", String(timestamp));
    body.append("folder", folder);
    body.append("public_id", `page-${pageNumber}`);
    body.append("signature", signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudinaryCloudName}/image/upload`, { method: "POST", body });
    const result = await response.json();
    if (!response.ok || !result.secure_url) throw new Error(result.error?.message || "Cloudinary upload failed");
    return result.secure_url;
  }

  if (env.storageProvider !== "local") throw new Error(`Unsupported storage provider: ${env.storageProvider}`);
  const directory = path.resolve("uploads/generated");
  await fs.mkdir(directory, { recursive: true });
  let buffer;
  if (dataUri) {
    buffer = Buffer.from(dataUri[1], "base64");
  } else {
    const response = await fetch(sourceUrl);
    if (!response.ok) throw new Error("Unable to download generated panel");
    buffer = Buffer.from(await response.arrayBuffer());
  }
  const filename = `${bookId}-page-${pageNumber}.png`;
  await fs.writeFile(path.join(directory, filename), buffer);
  return `/uploads/generated/${filename}`;
}

export async function uploadImageFile(file, folder = "doraemon-comic-world/uploads") {
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    if (env.storageProvider === "local") {
      const directory = path.resolve("uploads/covers");
      await fs.mkdir(directory, { recursive: true });
      const filename = `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`;
      await fs.copyFile(file.path, path.join(directory, filename));
      return `/uploads/covers/${filename}`;
    }
    throw Object.assign(new Error("Cloudinary credentials are required for AI provider media"), { status: 503 });
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${env.cloudinaryApiSecret}`).digest("hex");
  const body = new FormData();
  body.append("file", new Blob([await fs.readFile(file.path)], { type: file.mimetype }));
  body.append("api_key", env.cloudinaryApiKey);
  body.append("timestamp", String(timestamp));
  body.append("folder", folder);
  body.append("signature", signature);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudinaryCloudName}/image/upload`, { method: "POST", body });
  const result = await response.json();
  if (!response.ok || !result.secure_url) throw new Error(result.error?.message || "Cloudinary upload failed");
  return result.secure_url;
}

export async function storeGeneratedVideo(sourceUrl, jobId) {
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    if (env.storageProvider === "local") return sourceUrl;
    throw Object.assign(new Error("Cloudinary credentials are required to persist generated videos"), { status: 503, expose: true });
  }

  let url;
  try {
    url = new URL(sourceUrl);
  } catch {
    throw Object.assign(new Error("Replicate returned an invalid video URL"), { status: 502, expose: true });
  }
  if (url.protocol !== "https:" || !(url.hostname === "replicate.delivery" || url.hostname.endsWith(".replicate.delivery"))) {
    throw Object.assign(new Error("Replicate returned a video URL from an untrusted host"), { status: 502, expose: true });
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "doraemon-comic-world/videos";
  const publicId = `video-${jobId}`;
  const signature = crypto.createHash("sha1")
    .update(`folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${env.cloudinaryApiSecret}`)
    .digest("hex");
  const body = new FormData();
  body.append("file", sourceUrl);
  body.append("api_key", env.cloudinaryApiKey);
  body.append("timestamp", String(timestamp));
  body.append("folder", folder);
  body.append("public_id", publicId);
  body.append("signature", signature);

  let response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudinaryCloudName}/video/upload`, { method: "POST", body });
  } catch (error) {
    throw Object.assign(new Error(`Unable to connect to Cloudinary video storage: ${error.message}`), { status: 502, expose: true });
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw Object.assign(new Error(`Cloudinary returned an invalid video upload response (HTTP ${response.status})`), { status: 502, expose: true });
  }
  if (!response.ok || !result.secure_url) {
    throw Object.assign(new Error(result.error?.message || `Cloudinary video upload failed (HTTP ${response.status})`), { status: 502, expose: true });
  }
  return result.secure_url;
}
