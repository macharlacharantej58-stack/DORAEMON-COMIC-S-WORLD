import assert from "node:assert/strict";
import test from "node:test";
import { validateMongoUri } from "../config/database.js";

test("requires a MongoDB connection string", () => {
  assert.throws(() => validateMongoUri(""), /MONGODB_URI is required/);
});

test("rejects malformed MongoDB connection strings", () => {
  assert.throws(() => validateMongoUri("not-a-mongodb-uri"), /URL-encode reserved characters/);
});

test("rejects the Atlas placeholder hostname", () => {
  assert.throws(
    () => validateMongoUri("mongodb+srv://user:password@CLUSTER.mongodb.net/app"),
    /Atlas placeholder/,
  );
});

test("rejects unfilled Atlas credentials", () => {
  assert.throws(
    () => validateMongoUri("mongodb+srv://<username>:<password>@cluster0.example.mongodb.net/app"),
    /Atlas placeholder/,
  );
});

test("accepts a cluster-specific Atlas connection string", () => {
  const uri = "mongodb+srv://user:password@cluster0.example.mongodb.net/app";
  assert.equal(validateMongoUri(uri), uri);
});
