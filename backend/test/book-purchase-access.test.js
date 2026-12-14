import assert from "node:assert/strict";
import test from "node:test";
import paymentRoutes from "../routes/payments.js";
import { requireAccess, requireAuth } from "../middleware/auth.js";

test("Razorpay book checkout requires authentication but not an AI platform pass", () => {
  const route = paymentRoutes.stack.find((layer) => layer.route?.path === "/book/:bookId/order");
  assert.ok(route, "book-order route should be registered");
  const middleware = route.route.stack.map((layer) => layer.handle);
  assert.ok(middleware.includes(requireAuth));
  assert.ok(!middleware.includes(requireAccess));
});
