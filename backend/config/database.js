import mongoose from "mongoose";

export function validateMongoUri(uri) {
  if (!uri) throw new Error("MONGODB_URI is required");

  if (/CLUSTER\.mongodb\.net|<(?:username|password|cluster)>/i.test(uri)) {
    throw new Error("MONGODB_URI still contains an Atlas placeholder. Replace it with the real cluster URI and encoded credentials from MongoDB Atlas.");
  }

  let connection;
  try {
    connection = new URL(uri);
  } catch {
    throw new Error("MONGODB_URI must be a valid MongoDB connection string. Copy the full URI from Atlas and URL-encode reserved characters in the database credentials.");
  }

  if (!["mongodb:", "mongodb+srv:"].includes(connection.protocol)) {
    throw new Error("MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme");
  }

  if (connection.hostname.toLowerCase() === "cluster.mongodb.net") {
    throw new Error("MONGODB_URI still uses the Atlas placeholder host `CLUSTER.mongodb.net`. Set it to the connection string for your actual Atlas cluster.");
  }

  return uri;
}

export async function connectDatabase(uri) {
  validateMongoUri(uri);
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log(`MongoDB connected: ${mongoose.connection.host}`);
}

