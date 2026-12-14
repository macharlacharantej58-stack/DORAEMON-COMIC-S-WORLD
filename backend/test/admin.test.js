import assert from "node:assert/strict";
import test from "node:test";
import { Purchase } from "../models/index.js";

test("purchase records support both paid purchases and admin-granted access", async () => {
  const purchase = new Purchase({
    user: "507f1f77bcf86cd799439011",
    book: "507f1f77bcf86cd799439012",
    amount: 0,
    source: "admin",
    status: "active",
  });

  assert.deepEqual(Purchase.schema.path("source").enumValues, ["payment", "admin"]);
  assert.deepEqual(Purchase.schema.path("status").enumValues, ["active", "refunded", "revoked"]);
  await purchase.validate();
});
