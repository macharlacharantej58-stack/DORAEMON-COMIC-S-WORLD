import assert from "node:assert/strict";
import test from "node:test";
import { validateMongoUri } from "../config/database.js";

test("requires a MongoDB connection string", () => {
  assert.throws(() => validateMongoUri(""), /MONGODB_URI is required/);
});

test("rejects unsupported connection string schemes", () => {
  assert.throws(() => validateMongoUri("not-a-mongodb-uri"), /must use the mongodb:\/\//);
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

test("accepts a legacy replica-set URI with multiple seed hosts", () => {
  const uri = "mongodb://user:password@ac-00.example.net:27017,ac-01.example.net:27017,ac-02.example.net:27017/?ssl=true&replicaSet=atlas-example&authSource=admin";
  assert.equal(validateMongoUri(uri), uri);
});

test("accepts a cluster-specific Atlas connection string", () => {
  const uri = "mongodb+srv://user:password@cluster0.example.mongodb.net/app";
  assert.equal(validateMongoUri(uri), uri);
});

test("accepts comma-separated replica-set hosts", () => {
  const uri = "mongodb://user:password@db-00.example.net:27017,db-01.example.net:27017,db-02.example.net:27017/app?replicaSet=atlas-example";
  assert.equal(validateMongoUri(uri), uri);
});

test("rejects a MongoDB URI without a host", () => {
  assert.throws(() => validateMongoUri("mongodb://user:password@/app"), /must include at least one MongoDB host/);
});
