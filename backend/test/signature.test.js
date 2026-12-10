import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { verifySignature } from "../utils/signature.js";

test("accepts a valid HMAC signature", () => {
  const secret = "test-secret";
  const payload = "order_123|payment_456";
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  assert.equal(verifySignature(payload, signature, secret), true);
});

test("rejects tampered or missing signatures", () => {
  assert.equal(verifySignature("payload", "tampered", "secret"), false);
  assert.equal(verifySignature("payload", undefined, "secret"), false);
});
