import crypto from "node:crypto";
import fs from "node:fs/promises";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env.js";

function getCloudinary() {
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    throw Object.assign(new Error("Cloudinary credentials are required for private PDF storage"), { status: 503 });
  }
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });
  return cloudinary;
}

export async function storePrivatePdf(filePath, ownerId) {
  if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
    if (env.nodeEnv === "production") {
      throw Object.assign(new Error("Cloudinary credentials are required for private PDF storage"), { status: 503 });
    }
    return { sourcePdfStorage: "local", originalPdfUrl: filePath };
  }

  const result = await getCloudinary().uploader.upload(filePath, {
    public_id: `doraemon-comic-world/private-pdfs/${ownerId}/${crypto.randomUUID()}.pdf`,
    resource_type: "raw",
    type: "authenticated",
    overwrite: false,
    use_filename: false,
  });
  if (!result.public_id) throw new Error("Cloudinary did not return a private PDF identifier");
  return { sourcePdfStorage: "cloudinary", sourcePdfPublicId: result.public_id };
}

export async function readPrivatePdf(book) {
  if (book.sourcePdfStorage === "cloudinary") {
    if (!book.sourcePdfPublicId) throw new Error("The original private PDF is missing its Cloudinary identifier");
    const cloud = getCloudinary();
    const downloadUrl = cloud.utils.private_download_url(book.sourcePdfPublicId, "pdf", {
      resource_type: "raw",
      type: "authenticated",
      expires_at: Math.floor(Date.now() / 1000) + 300,
      attachment: true,
    });
    const response = await fetch(downloadUrl);
    if (!response.ok) throw new Error(`Cloudinary private PDF download failed (${response.status})`);
    return Buffer.from(await response.arrayBuffer());
  }
  if (book.sourcePdfStorage === "local" && book.originalPdfUrl) return fs.readFile(book.originalPdfUrl);
  throw new Error("The original private PDF is unavailable");
}

export async function deletePrivatePdf(source) {
  if (source.sourcePdfStorage === "cloudinary") {
    if (!source.sourcePdfPublicId) throw new Error("The original private PDF is missing its Cloudinary identifier");
    const result = await getCloudinary().uploader.destroy(source.sourcePdfPublicId, {
      resource_type: "raw",
      type: "authenticated",
      invalidate: true,
    });
    if (!["ok", "not found"].includes(result.result)) {
      throw new Error("Cloudinary did not confirm private PDF deletion");
    }
    return;
  }
  if (source.sourcePdfStorage === "local" && source.originalPdfUrl) await fs.unlink(source.originalPdfUrl);
}
