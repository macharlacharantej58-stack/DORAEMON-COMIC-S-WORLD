import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { connectDatabase } from "../config/database.js";
import { env } from "../config/env.js";
import { Book } from "../models/index.js";
import { deletePrivatePdf, storePrivatePdf } from "../services/private-pdf-storage.js";

const uploadsDirectory = path.resolve("uploads");

async function migratePrivatePdfs() {
  await connectDatabase(env.mongoUri);
  const books = await Book.find({
    originalPdfUrl: { $type: "string", $ne: "" },
    $or: [{ sourcePdfStorage: "local" }, { sourcePdfStorage: { $exists: false } }],
  }).select("+originalPdfUrl +sourcePdfStorage +sourcePdfPublicId");
  let migrated = 0;

  for (const book of books) {
    const sourcePath = path.resolve(book.originalPdfUrl);
    if (!sourcePath.startsWith(`${uploadsDirectory}${path.sep}`)) {
      throw new Error(`Refusing to migrate a PDF outside the uploads directory for book ${book._id}`);
    }

    const storedPdf = await storePrivatePdf(sourcePath, book.createdBy?.toString() || "legacy");
    if (storedPdf.sourcePdfStorage !== "cloudinary") {
      throw new Error("Cloudinary is required to migrate existing PDFs");
    }

    book.sourcePdfStorage = storedPdf.sourcePdfStorage;
    book.sourcePdfPublicId = storedPdf.sourcePdfPublicId;
    book.originalPdfUrl = undefined;
    try {
      await book.save();
    } catch (error) {
      await deletePrivatePdf(storedPdf).catch((cleanupError) => {
        console.error("Unable to clean up Cloudinary PDF after a failed migration update", cleanupError);
      });
      throw error;
    }
    await fs.unlink(sourcePath);
    migrated += 1;
    console.log(`Migrated private PDF for book ${book._id}`);
  }

  console.log(`Migrated ${migrated} private PDF(s) to Cloudinary`);
}

migratePrivatePdfs()
  .catch((error) => {
    console.error("Private PDF migration failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
