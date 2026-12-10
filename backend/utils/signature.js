import crypto from "node:crypto";

export function verifySignature(payload, signature, secret) {
  if (!signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf8");
  const provided = Buffer.from(signature, "utf8");
  return provided.length === expectedBuffer.length && crypto.timingSafeEqual(expectedBuffer, provided);
}
