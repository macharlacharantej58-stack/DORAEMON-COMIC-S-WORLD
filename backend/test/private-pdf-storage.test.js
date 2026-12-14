import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env.js";
import { deletePrivatePdf, readPrivatePdf, storePrivatePdf } from "../services/private-pdf-storage.js";

test("private PDFs use authenticated Cloudinary raw storage and signed server-side downloads", async () => {
  const original = {
    cloudName: env.cloudinaryCloudName,
    apiKey: env.cloudinaryApiKey,
    apiSecret: env.cloudinaryApiSecret,
    nodeEnv: env.nodeEnv,
    config: cloudinary.config(),
    upload: cloudinary.uploader.upload,
    destroy: cloudinary.uploader.destroy,
    privateDownloadUrl: cloudinary.utils.private_download_url,
    fetch: globalThis.fetch,
  };
  let uploadOptions;
  let downloadOptions;
  let destroyOptions;
  let downloadedUrl;

  try {
    env.cloudinaryCloudName = "test-cloud";
    env.cloudinaryApiKey = "test-key";
    env.cloudinaryApiSecret = "test-secret";
    env.nodeEnv = "test";
    cloudinary.uploader.upload = async (_filePath, options) => {
      uploadOptions = options;
      return { public_id: options.public_id };
    };
    cloudinary.uploader.destroy = async (_publicId, options) => {
      destroyOptions = options;
      return { result: "ok" };
    };
    cloudinary.utils.private_download_url = (publicId, format, options) => {
      downloadOptions = { publicId, format, ...options };
      return "https://cloudinary.invalid/signed-private-pdf";
    };
    globalThis.fetch = async (url) => {
      downloadedUrl = url;
      return { ok: true, arrayBuffer: async () => Buffer.from("%PDF-test") };
    };

    const storedPdf = await storePrivatePdf("temporary-upload.pdf", "user-123");
    const buffer = await readPrivatePdf(storedPdf);
    await deletePrivatePdf(storedPdf);

    assert.equal(storedPdf.sourcePdfStorage, "cloudinary");
    assert.match(storedPdf.sourcePdfPublicId, /^doraemon-comic-world\/private-pdfs\/user-123\/.+\.pdf$/);
    assert.equal(uploadOptions.resource_type, "raw");
    assert.equal(uploadOptions.type, "authenticated");
    assert.equal(uploadOptions.overwrite, false);
    assert.equal(downloadOptions.publicId, storedPdf.sourcePdfPublicId);
    assert.equal(downloadOptions.format, "pdf");
    assert.equal(downloadOptions.resource_type, "raw");
    assert.equal(downloadOptions.type, "authenticated");
    assert.equal(downloadOptions.attachment, true);
    assert.equal(downloadedUrl, "https://cloudinary.invalid/signed-private-pdf");
    assert.equal(buffer.toString(), "%PDF-test");
    assert.equal(destroyOptions.resource_type, "raw");
    assert.equal(destroyOptions.type, "authenticated");
  } finally {
    env.cloudinaryCloudName = original.cloudName;
    env.cloudinaryApiKey = original.apiKey;
    env.cloudinaryApiSecret = original.apiSecret;
    env.nodeEnv = original.nodeEnv;
    cloudinary.config(original.config);
    cloudinary.uploader.upload = original.upload;
    cloudinary.uploader.destroy = original.destroy;
    cloudinary.utils.private_download_url = original.privateDownloadUrl;
    globalThis.fetch = original.fetch;
  }
});

test("local private PDF storage remains available for development and legacy records", async () => {
  const original = {
    cloudName: env.cloudinaryCloudName,
    apiKey: env.cloudinaryApiKey,
    apiSecret: env.cloudinaryApiSecret,
    nodeEnv: env.nodeEnv,
  };
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "dcw-private-pdf-"));
  const filePath = path.join(directory, "source.pdf");
  const contents = Buffer.from("%PDF-legacy");

  try {
    env.cloudinaryCloudName = "";
    env.cloudinaryApiKey = "";
    env.cloudinaryApiSecret = "";
    env.nodeEnv = "development";
    await fs.writeFile(filePath, contents);
    const storedPdf = await storePrivatePdf(filePath, "user-123");
    assert.equal(storedPdf.sourcePdfStorage, "local");
    assert.deepEqual(await readPrivatePdf(storedPdf), contents);
    await deletePrivatePdf(storedPdf);
    await assert.rejects(fs.access(filePath), { code: "ENOENT" });
  } finally {
    env.cloudinaryCloudName = original.cloudName;
    env.cloudinaryApiKey = original.apiKey;
    env.cloudinaryApiSecret = original.apiSecret;
    env.nodeEnv = original.nodeEnv;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
