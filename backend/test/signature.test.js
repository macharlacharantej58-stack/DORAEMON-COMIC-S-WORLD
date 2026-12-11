import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { getVerifiedCashfreeEntryPayment, verifyCashfreeWebhookSignature } from "../utils/cashfree.js";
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

test("validates Cashfree webhook signatures against the raw body and timestamp", () => {
  const secret = "cashfree-test-secret";
  const timestamp = "1700000000000";
  const rawBody = Buffer.from('{"type":"PAYMENT_LINK_EVENT"}');
  const signature = crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody.toString("utf8")}`).digest("base64");
  assert.equal(verifyCashfreeWebhookSignature(rawBody, signature, timestamp, secret), true);
  assert.equal(verifyCashfreeWebhookSignature(rawBody, signature, "1700000000001", secret), false);
  assert.equal(verifyCashfreeWebhookSignature(Buffer.from("tampered"), signature, timestamp, secret), false);
  assert.equal(verifyCashfreeWebhookSignature(rawBody, undefined, timestamp, secret), false);
});

test("accepts only a fully paid one-rupee Cashfree entry-link event", () => {
  const event = {
    type: "PAYMENT_LINK_EVENT",
    data: {
      link_url: "https://payments.cashfree.com/links/pbes4uq3gpr0_e9H4",
      link_status: "PAID",
      link_currency: "INR",
      link_amount: "1.00",
      link_amount_paid: "1.00",
      customer_details: { customer_email: "reader@example.com" },
      order: { order_id: "cf_order", transaction_id: 12345, transaction_status: "SUCCESS" },
    },
  };
  assert.deepEqual(getVerifiedCashfreeEntryPayment(event), {
    orderId: "cf_order",
    transactionId: "12345",
    customerEmail: "reader@example.com",
  });
  assert.equal(getVerifiedCashfreeEntryPayment({
    ...event,
    data: { ...event.data, link_amount_paid: "0.50" },
  }), null);
  assert.equal(getVerifiedCashfreeEntryPayment({
    ...event,
    data: { ...event.data, link_url: "https://payments.cashfree.com/links/another-link" },
  }), null);
});
