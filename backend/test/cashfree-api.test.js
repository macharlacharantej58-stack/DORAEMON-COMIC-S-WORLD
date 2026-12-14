import assert from "node:assert/strict";
import test from "node:test";
import { env } from "../config/env.js";
import { findCashfreePlatformPayment, verifyCashfreePlatformPayment } from "../services/cashfree.js";

const expectedEmail = "reader@example.com";
const linkId = "platform-entry";
const paidOrder = {
  order_id: "order_paid",
  link_id: linkId,
  order_status: "PAID",
  order_amount: 1,
  order_currency: "INR",
  customer_details: { customer_email: expectedEmail },
  created_at: "2026-12-13T10:00:00Z",
};
const paidOrderDetails = {
  ...paidOrder,
  cf_order_id: "cf_order_paid",
};
const paidTransactions = [{
  order_id: "order_paid",
  cf_payment_id: "payment_123",
  payment_status: "SUCCESS",
  payment_currency: "INR",
  payment_amount: 1,
  payment_completion_time: "2026-12-13T10:01:00Z",
}];

function providerFetch({ orders = [paidOrder], order = paidOrderDetails, payments = paidTransactions } = {}) {
  return async (url, options) => {
    assert.equal(options.headers["x-api-version"], "2026-01-01");
    assert.equal(options.headers["x-client-id"], "cashfree-test-client");
    assert.equal(options.headers["x-client-secret"], "cashfree-test-secret");
    if (url.endsWith("/links/platform-entry/orders?status=PAID")) return { ok: true, status: 200, json: async () => orders };
    if (url.endsWith("/orders/order_paid/payments")) return { ok: true, status: 200, json: async () => payments };
    if (url.endsWith("/orders/order_paid")) return { ok: true, status: 200, json: async () => order };
    throw new Error(`Unexpected Cashfree API request: ${url}`);
  };
}

async function withCashfreeApi(mockFetch, callback) {
  const previous = {
    clientId: env.cashfreeClientId,
    clientSecret: env.cashfreeClientSecret,
    environment: env.cashfreeEnvironment,
    linkId: env.cashfreePlatformLinkId,
    fetch: globalThis.fetch,
  };
  env.cashfreeClientId = "cashfree-test-client";
  env.cashfreeClientSecret = "cashfree-test-secret";
  env.cashfreeEnvironment = "production";
  env.cashfreePlatformLinkId = linkId;
  globalThis.fetch = mockFetch;
  try {
    await callback();
  } finally {
    env.cashfreeClientId = previous.clientId;
    env.cashfreeClientSecret = previous.clientSecret;
    env.cashfreeEnvironment = previous.environment;
    env.cashfreePlatformLinkId = previous.linkId;
    globalThis.fetch = previous.fetch;
  }
}

test("recovers a pass only from a matching, provider-confirmed Cashfree order and payment", async () => {
  await withCashfreeApi(providerFetch(), async () => {
    const payment = await findCashfreePlatformPayment(expectedEmail);
    assert.deepEqual(payment, {
      orderId: "order_paid",
      transactionId: "payment_123",
      customerEmail: expectedEmail,
      status: "paid",
      verifiedAt: new Date("2026-12-13T10:01:00Z"),
    });
  });
});

test("does not recover another email's payment or a failed provider payment", async () => {
  await withCashfreeApi(providerFetch(), async () => {
    assert.equal(await findCashfreePlatformPayment("other@example.com"), null);
    assert.equal(await verifyCashfreePlatformPayment({
      orderId: "order_paid",
      email: "other@example.com",
    }), null);
    assert.equal(await verifyCashfreePlatformPayment({
      orderId: "order_paid",
      email: expectedEmail,
      transactionId: "different_payment",
    }), null);
  });
});

test("reports invalid Cashfree API credentials without accepting the payment", async () => {
  await withCashfreeApi(async () => ({
    ok: false,
    status: 401,
    json: async () => ({ message: "Authentication failed" }),
  }), async () => {
    await assert.rejects(
      findCashfreePlatformPayment(expectedEmail),
      (error) => error.status === 502 && error.expose && error.message === "Authentication failed",
    );
  });
});
