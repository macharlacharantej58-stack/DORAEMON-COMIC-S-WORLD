import assert from "node:assert/strict";
import test from "node:test";
import { requireAccess } from "../middleware/auth.js";
import { Payment } from "../models/index.js";

async function runAccessCheck(user) {
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let continued = false;
  let forwardedError;
  const originalFindOne = Payment.findOne;
  try {
    Payment.findOne = () => ({ sort: async () => null });
    await requireAccess(
      { user },
      response,
      (error) => {
        if (error) forwardedError = error;
        else continued = true;
      },
    );
  } finally {
    Payment.findOne = originalFindOne;
  }
  if (forwardedError) throw forwardedError;
  return { response, continued };
}

test("active passes authorize upload and AI middleware", () => {
  const check = runAccessCheck({
    emailVerified: true,
    accessPaid: true,
    accessExpiresAt: new Date(Date.now() + 60_000),
  });
  return check.then(({ response, continued }) => {
    assert.equal(continued, true);
    assert.equal(response.statusCode, 200);
  });
});

test("expired and unpaid passes receive a payment-required response", async () => {
  for (const user of [
    { emailVerified: true, accessPaid: true, accessExpiresAt: new Date(Date.now() - 60_000), email: "reader@example.com" },
    { emailVerified: true, accessPaid: false, email: "reader@example.com" },
  ]) {
    const { response, continued } = await runAccessCheck(user);
    assert.equal(continued, false);
    assert.equal(response.statusCode, 402);
    assert.equal(response.body.code, "ACCESS_PAYMENT_REQUIRED");
  }
});

test("unverified account emails cannot authorize AI processing", async () => {
  const { response, continued } = await runAccessCheck({
    emailVerified: false,
    accessPaid: true,
    accessExpiresAt: new Date(Date.now() + 60_000),
  });
  assert.equal(continued, false);
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.code, "EMAIL_VERIFICATION_REQUIRED");
});
