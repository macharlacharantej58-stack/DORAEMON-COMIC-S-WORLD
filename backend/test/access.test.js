import assert from "node:assert/strict";
import test from "node:test";
import { getPlatformPassExpiry, isPlatformPassActive } from "../utils/access.js";

test("legacy passes remain active while dated passes expire at their stored date", () => {
  const now = new Date("2026-12-12T00:00:00.000Z");
  assert.equal(isPlatformPassActive({ accessPaid: true }, now), true);
  assert.equal(isPlatformPassActive({ accessPaid: false }, now), false);
  assert.equal(isPlatformPassActive({ accessPaid: true, accessExpiresAt: new Date("2026-12-13T00:00:00.000Z") }, now), true);
  assert.equal(isPlatformPassActive({ accessPaid: true, accessExpiresAt: now }, now), false);
});

test("pass expiry uses the configured duration from the activation date", () => {
  const activatedAt = new Date("2026-12-12T00:00:00.000Z");
  assert.equal(
    getPlatformPassExpiry(activatedAt, 365).toISOString(),
    "2027-12-12T00:00:00.000Z",
  );
});
