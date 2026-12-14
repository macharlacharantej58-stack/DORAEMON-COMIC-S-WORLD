import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import {
  getCashfreeEntryPayment,
  getCashfreePlatformPayment,
  getCashfreeWebhookIdempotencyKey,
  getVerifiedCashfreeEntryPayment,
  isCashfreeWebhookTimestampFresh,
  isCashfreeWebhookVersionSupported,
  parseCashfreeWebhookPayload,
  verifyCashfreeWebhookSignature,
} from "../utils/cashfree.js";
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
  const signature = crypto.createHmac("sha256", secret).update(timestamp).update(rawBody).digest("base64");
  assert.equal(verifyCashfreeWebhookSignature(rawBody, signature, timestamp, secret), true);
  assert.equal(verifyCashfreeWebhookSignature(rawBody, signature, "1700000000001", secret), false);
  assert.equal(verifyCashfreeWebhookSignature(Buffer.from("tampered"), signature, timestamp, secret), false);
  assert.equal(verifyCashfreeWebhookSignature(rawBody, undefined, timestamp, secret), false);
  assert.equal(verifyCashfreeWebhookSignature(rawBody, signature, "not-a-timestamp", secret), false);
  assert.equal(verifyCashfreeWebhookSignature(rawBody, `${signature}junk`, timestamp, secret), false);
});

test("enforces a retry-compatible Cashfree webhook timestamp window", () => {
  const now = 1_800_000_000_000;
  assert.equal(isCashfreeWebhookTimestampFresh(String(now), now), true);
  assert.equal(isCashfreeWebhookTimestampFresh(String(now - 24 * 60 * 60 * 1000), now), true);
  assert.equal(isCashfreeWebhookTimestampFresh(String(now - 24 * 60 * 60 * 1000 - 1), now), false);
  assert.equal(isCashfreeWebhookTimestampFresh(String(now + 5 * 60 * 1000), now), true);
  assert.equal(isCashfreeWebhookTimestampFresh(String(now + 5 * 60 * 1000 + 1), now), false);
  assert.equal(isCashfreeWebhookTimestampFresh("not-a-timestamp", now), false);
});

test("accepts only documented Cashfree webhook version headers", () => {
  for (const version of ["1", "2023-08-01", "2025-01-01", "2026-01-01"]) {
    assert.equal(isCashfreeWebhookVersionSupported(version), true);
  }
  assert.equal(isCashfreeWebhookVersionSupported(undefined), false);
  assert.equal(isCashfreeWebhookVersionSupported("2099-01-01"), false);
});

test("uses Cashfree idempotency headers when available and raw-body hashes for older versions", () => {
  const rawBody = Buffer.from('{"type":"PAYMENT_LINK_EVENT"}');
  const key = "a".repeat(43) + "=";
  assert.match(getCashfreeWebhookIdempotencyKey(rawBody, key, "2025-01-01"), /^[a-f\d]{64}$/);
  assert.equal(getCashfreeWebhookIdempotencyKey(rawBody, undefined, "2025-01-01"), null);
  assert.equal(getCashfreeWebhookIdempotencyKey(rawBody, "malformed", "2026-01-01"), null);
  assert.equal(
    getCashfreeWebhookIdempotencyKey(rawBody, undefined, "2023-08-01"),
    getCashfreeWebhookIdempotencyKey(rawBody, undefined, "2023-08-01"),
  );
});

test("parses signed JSON and Cashfree form-encoded webhook payloads", () => {
  const payload = { type: "PAYMENT_LINK_EVENT", version: 1, data: { link_status: "PAID" } };
  assert.deepEqual(parseCashfreeWebhookPayload(Buffer.from(JSON.stringify(payload))), payload);
  assert.deepEqual(
    parseCashfreeWebhookPayload(Buffer.from("type=PAYMENT_LINK_EVENT"), payload),
    payload,
  );
  assert.deepEqual(
    parseCashfreeWebhookPayload(Buffer.from("type=PAYMENT_LINK_EVENT"), {
      type: "PAYMENT_LINK_EVENT",
      version: "1",
      data: JSON.stringify(payload.data),
    }),
    { type: "PAYMENT_LINK_EVENT", version: "1", data: payload.data },
  );
  assert.equal(parseCashfreeWebhookPayload(Buffer.from(""), null), null);
});

test("accepts only a fully paid one-rupee Cashfree entry-link event", () => {
  const event = {
    type: "PAYMENT_LINK_EVENT",
    version: 1,
    event_time: "2025-01-15T12:20:29+05:30",
    data: {
      cf_link_id: 1576977,
      link_id: "platform-entry",
      link_url: "https://payments.cashfree.com/links/pbes4uq3gpr0_e9H4",
      link_status: "PAID",
      link_currency: "INR",
      link_amount: "1.00",
      link_amount_paid: "1.00",
      customer_details: { customer_email: "reader@example.com" },
      order: { order_id: "cf_order", transaction_id: 12345, transaction_status: "SUCCESS" },
    },
  };
  assert.deepEqual(getVerifiedCashfreeEntryPayment(event, "platform-entry"), {
    orderId: "cf_order",
    transactionId: "12345",
    customerEmail: "reader@example.com",
  });
  assert.deepEqual(getVerifiedCashfreeEntryPayment({ ...event, version: "1" }, "platform-entry"), {
    orderId: "cf_order",
    transactionId: "12345",
    customerEmail: "reader@example.com",
  });
  assert.equal(getVerifiedCashfreeEntryPayment({
    ...event,
    data: { ...event.data, link_amount_paid: "0.50" },
  }, "platform-entry"), null);
  assert.equal(getVerifiedCashfreeEntryPayment({
    ...event,
    data: { ...event.data, link_id: "another-link" },
  }, "platform-entry"), null);
  assert.equal(getVerifiedCashfreeEntryPayment(event, "different-link"), null);
});

test("treats a partially paid Cashfree payment link as pending", () => {
  const event = {
    type: "PAYMENT_LINK_EVENT",
    version: 1,
    event_time: "2025-01-15T12:20:29+05:30",
    data: {
      cf_link_id: 1576977,
      link_id: "platform-entry",
      link_url: "https://payments.cashfree.com/links/pbes4uq3gpr0_e9H4",
      link_status: "PARTIALLY_PAID",
      link_currency: "INR",
      link_amount: "1.00",
      link_amount_paid: "0.50",
      customer_details: { customer_email: "reader@example.com" },
      order: { order_id: "cf_order", transaction_id: "cf_txn", transaction_status: "SUCCESS" },
    },
  };
  assert.equal(getCashfreeEntryPayment(event, "platform-entry").status, "pending");
  assert.equal(getVerifiedCashfreeEntryPayment(event, "platform-entry"), null);
});

test("recognizes Cashfree payment-link cancellation and expiry events without an order", () => {
  for (const [linkStatus, status] of [["CANCELLED", "cancelled"], ["EXPIRED", "expired"]]) {
    const event = {
      type: "PAYMENT_LINK_EVENT",
      version: 1,
      data: {
        link_id: "platform-entry",
        link_url: "https://payments-test.cashfree.com/links/platform-entry",
        link_status: linkStatus,
        link_currency: "INR",
        link_amount: "1.00",
        link_amount_paid: "0.00",
        order: null,
      },
    };
    assert.deepEqual(getCashfreeEntryPayment(event, "platform-entry"), {
      orderId: null,
      transactionId: null,
      customerEmail: "",
      linkId: "platform-entry",
      status,
    });
  }
});

test("parses documented Cashfree failed payment events only for the configured payment link", () => {
  const failedEvent = {
    type: "PAYMENT_FAILED_WEBHOOK",
    event_time: "2025-01-15T12:20:29+05:30",
    data: {
      order: {
        order_id: "CFPay_platform-order",
        order_amount: 1,
        order_currency: "INR",
        order_tags: { cf_link_id: "1576977", link_id: "platform-entry" },
      },
      payment: {
        cf_payment_id: "1504280029",
        payment_status: "FAILED",
        payment_amount: 1,
        payment_currency: "INR",
        payment_message: "Bank declined payment",
      },
      customer_details: { customer_email: "reader@example.com" },
      error_details: { error_description: "Bank declined payment" },
    },
  };
  assert.deepEqual(getCashfreePlatformPayment(failedEvent, "platform-entry"), {
    orderId: "CFPay_platform-order",
    transactionId: "1504280029",
    customerEmail: "reader@example.com",
    status: "failed",
    failureReason: "Bank declined payment",
  });
  assert.equal(getCashfreePlatformPayment({
    ...failedEvent,
    data: {
      ...failedEvent.data,
      payment: { ...failedEvent.data.payment, payment_amount: 0.5 },
    },
  }, "platform-entry").status, "failed");
  const userDropped = {
    ...failedEvent,
    type: "PAYMENT_USER_DROPPED_WEBHOOK",
    data: {
      ...failedEvent.data,
      payment: { ...failedEvent.data.payment, payment_status: "USER_DROPPED" },
    },
  };
  assert.equal(getCashfreePlatformPayment(userDropped, "platform-entry").status, "cancelled");
  assert.equal(getCashfreePlatformPayment(failedEvent, "different-link"), null);
});

test("ignores generic success events and never treats partial payment amounts as paid", () => {
  const event = {
    type: "PAYMENT_SUCCESS_WEBHOOK",
    data: {
      order: {
        order_id: "CFPay_platform-order",
        order_amount: 1,
        order_currency: "INR",
        order_tags: { link_id: "platform-entry" },
      },
      payment: {
        cf_payment_id: "1504280029",
        payment_status: "SUCCESS",
        payment_amount: 0.5,
        payment_currency: "INR",
      },
      customer_details: { customer_email: "reader@example.com" },
    },
  };
  assert.equal(getCashfreePlatformPayment(event, "platform-entry"), null);
  assert.equal(getCashfreePlatformPayment({
    ...event,
    data: { ...event.data, order: { ...event.data.order, order_amount: 2 } },
  }, "platform-entry"), null);
});
