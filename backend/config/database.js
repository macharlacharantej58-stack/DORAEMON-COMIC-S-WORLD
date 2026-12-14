import mongoose from "mongoose";

export function validateMongoUri(uri) {
  if (typeof uri !== "string" || !uri.trim()) throw new Error("MONGODB_URI is required");
  const connectionString = uri.trim();

  if (/CLUSTER\.mongodb\.net|<[^>]+>/i.test(connectionString)) {
    throw new Error("MONGODB_URI still contains an Atlas placeholder. Replace it with the real cluster URI and encoded credentials from MongoDB Atlas.");
  }

  if (!/^mongodb(?:\+srv)?:\/\//i.test(connectionString)) {
    throw new Error("MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme");
  }

  const authority = connectionString.slice(connectionString.indexOf("://") + 3).split(/[/?#]/, 1)[0];
  const hosts = authority.slice(authority.lastIndexOf("@") + 1);
  if (!hosts || hosts.split(",").some((host) => !host)) {
    throw new Error("MONGODB_URI must include at least one MongoDB host");
  }

  return connectionString;
}

export function normalizeMongoConnectionError(error) {
  const authenticationRejected = error?.code === 18
    || error?.codeName === "AuthenticationFailed"
    || (error?.codeName === "AtlasError" && error?.code === 8000);
  if (!authenticationRejected) return error;

  return new Error("MongoDB Atlas authentication failed. Verify the Database Access username and password, URL-encode reserved characters in both, and use authSource=admin when the database user authenticates against admin.");
}

export async function connectDatabase(uri) {
  const connectionString = validateMongoUri(uri);
  mongoose.set("strictQuery", true);
  try {
    await mongoose.connect(connectionString, { serverSelectionTimeoutMS: 10000 });
  } catch (error) {
    throw normalizeMongoConnectionError(error);
  }
  console.log(`MongoDB connected: ${mongoose.connection.host}`);
}

