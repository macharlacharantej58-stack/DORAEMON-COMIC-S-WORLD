import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import test from "node:test";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { User } from "../models/index.js";

test("forwards database errors instead of reporting invalid credentials", async () => {
  const databaseError = new Error("database unavailable");
  const originalFindById = User.findById;
  User.findById = async () => { throw databaseError; };
  const token = jwt.sign({ sub: "507f1f77bcf86cd799439011" }, env.jwtSecret, {
    issuer: "doraemon-comic-world",
    audience: "doraemon-client",
  });
  let forwardedError;

  try {
    await requireAuth(
      { headers: { authorization: `Bearer ${token}` } },
      { status() { throw new Error("Unexpected authentication response"); } },
      (error) => { forwardedError = error; },
    );
  } finally {
    User.findById = originalFindById;
  }

  assert.equal(forwardedError, databaseError);
});
