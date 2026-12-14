import crypto from "node:crypto";

const SUPPORTED_WEBHOOK_VERSIONS = new Set(["1", "2023-08-01", "2025-01-01", "2026-01-01"]);
const IDEMPOTENCY_KEY_VERSIONS = new Set(["2025-01-01", "2026-01-01"]);
const MAX_WEBHOOK_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

export function verifyCashfreeWebhookSignature(rawBody, signature, timestamp, secret) {
  if (
    !Buffer.isBuffer(rawBody)
    || typeof signature !== "string"
    || !/^[A-Za-z0-9+/]{43}=$/.test(signature)
    || typeof timestamp !== "string"
    || !/^\d{13}$/.test(timestamp)
    || typeof secret !== "string"
    || !secret
  ) return false;
  const expected = crypto.createHmac("sha256", secret).update(timestamp).update(rawBody).digest();
  const provided = Buffer.from(signature, "base64");
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

export function isCashfreeWebhookTimestampFresh(timestamp, now = Date.now()) {
  if (typeof timestamp !== "string" || !/^\d{13}$/.test(timestamp)) return false;
  const timestampMs = Number(timestamp);
  return timestampMs >= now - MAX_WEBHOOK_AGE_MS && timestampMs <= now + MAX_FUTURE_SKEW_MS;
}

export function isCashfreeWebhookVersionSupported(version) {
  return typeof version === "string" && SUPPORTED_WEBHOOK_VERSIONS.has(version);
}

export function getCashfreeWebhookIdempotencyKey(rawBody, headerValue, version) {
  if (!Buffer.isBuffer(rawBody)) return null;
  const headerKey = typeof headerValue === "string" ? headerValue.trim() : "";
  if (headerKey && !/^[A-Za-z0-9+/]{43}=$/.test(headerKey)) return null;
  if (IDEMPOTENCY_KEY_VERSIONS.has(version) && !headerKey) return null;
  const material = headerKey ? `cashfree:${headerKey}` : rawBody;
  return crypto.createHash("sha256").update(material).digest("hex");
}

export function parseCashfreeWebhookPayload(rawBody, parsedBody) {
  if (!Buffer.isBuffer(rawBody)) return null;
  const rawText = rawBody.toString("utf8");
  try {
    return JSON.parse(rawText);
  } catch {
    if (parsedBody && typeof parsedBody === "object" && !Array.isArray(parsedBody)) {
      if (typeof parsedBody.payload === "string") {
        try {
          return JSON.parse(parsedBody.payload);
        } catch {
          return null;
        }
      }
      if (typeof parsedBody.data === "string") {
        try {
          const data = JSON.parse(parsedBody.data);
          if (data && typeof data === "object" && !Array.isArray(data)) return { ...parsedBody, data };
        } catch {
          return null;
        }
      }
      return parsedBody;
    }
    const formFields = Object.fromEntries(new URLSearchParams(rawText));
    if (Object.keys(formFields).length) return formFields;
    return null;
  }
}

function amountInPaise(value) {
  const match = String(value).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
}

export function getCashfreeEntryPayment(event, expectedLinkId) {
  const data = event?.data;
  let linkUrl;
  try {
    linkUrl = new URL(data?.link_url);
  } catch {
    return null;
  }

  const linkId = typeof data?.link_id === "string" ? data.link_id.trim() : "";
  const configuredLinkId = typeof expectedLinkId === "string" ? expectedLinkId.trim() : "";
  const linkStatus = String(data.link_status || "").toUpperCase();
  if (
    event.type !== "PAYMENT_LINK_EVENT"
    || ![1, "1"].includes(event.version)
    || !["payments.cashfree.com", "payments-test.cashfree.com"].includes(linkUrl.hostname)
    || !linkUrl.pathname.startsWith("/links/")
    || linkUrl.search
    || linkUrl.hash
    || !configuredLinkId
    || linkId !== configuredLinkId
    || data.link_currency !== "INR"
    || amountInPaise(data.link_amount) !== 100
  ) return null;

  if ((linkStatus === "CANCELLED" || linkStatus === "EXPIRED") && data.order == null) {
    return {
      orderId: null,
      transactionId: null,
      customerEmail: "",
      linkId,
      status: linkStatus.toLowerCase(),
    };
  }

  const order = data.order;
  const transactionId = order?.transaction_id;
  const customerEmail = data.customer_details?.customer_email;
  const transactionStatus = String(order?.transaction_status || "").toUpperCase();
  if (
    !order
    || typeof order.order_id !== "string"
    || !order.order_id.trim()
    || (typeof transactionId !== "string" && typeof transactionId !== "number")
    || !String(transactionId).trim()
  ) return null;

  let status;
  if (
    linkStatus === "PAID"
    && amountInPaise(data.link_amount_paid) === 100
    && transactionStatus === "SUCCESS"
  ) {
    status = "paid";
  } else if (
    linkStatus === "PARTIALLY_PAID"
    && amountInPaise(data.link_amount_paid) > 0
    && amountInPaise(data.link_amount_paid) < 100
    && transactionStatus === "SUCCESS"
  ) {
    status = "pending";
  } else {
    return null;
  }

  return {
    orderId: order.order_id.trim(),
    transactionId: String(transactionId),
    customerEmail: typeof customerEmail === "string" ? customerEmail.trim().toLowerCase() : "",
    status,
    linkId,
  };
}

export function getCashfreePlatformPayment(event, platformLinkId) {
  const data = event?.data;
  const order = data?.order;
  const payment = data?.payment;
  const expectedLinkId = typeof platformLinkId === "string" ? platformLinkId.trim() : "";
  const linkId = order?.order_tags?.link_id;
  const paymentId = payment?.cf_payment_id;
  const orderAmount = amountInPaise(order?.order_amount);
  const paymentAmount = amountInPaise(payment?.payment_amount);
  if (
    !expectedLinkId
    || !order
    || !payment
    || typeof order.order_id !== "string"
    || !order.order_id.trim()
    || String(linkId || "") !== expectedLinkId
    || order.order_currency !== "INR"
    || orderAmount !== 100
    || payment.payment_currency !== "INR"
    || paymentAmount === null
    || (typeof paymentId !== "string" && typeof paymentId !== "number")
    || !String(paymentId).trim()
  ) return null;

  const paymentStatus = String(payment.payment_status || "").toUpperCase();
  let status;
  const isFailed = event.type === "PAYMENT_FAILED_WEBHOOK" && paymentStatus === "FAILED";
  const isUserDropped = event.type === "PAYMENT_USER_DROPPED_WEBHOOK" && paymentStatus === "USER_DROPPED";
  if (
    paymentAmount > 0
    && paymentAmount <= 100
    && (isFailed || isUserDropped)
  ) {
    status = isUserDropped ? "cancelled" : "failed";
  } else {
    return null;
  }

  return {
    orderId: order.order_id.trim(),
    transactionId: String(paymentId),
    customerEmail: typeof data.customer_details?.customer_email === "string"
      ? data.customer_details.customer_email.trim().toLowerCase()
      : "",
    status,
    failureReason: typeof data.error_details?.error_description === "string"
      ? data.error_details.error_description.slice(0, 500)
      : typeof payment.payment_message === "string" && status === "failed"
        ? payment.payment_message.slice(0, 500)
        : undefined,
  };
}

export function getVerifiedCashfreeEntryPayment(event, expectedLinkId) {
  const details = getCashfreeEntryPayment(event, expectedLinkId);
  if (details?.status !== "paid") return null;
  const { status, failureReason, linkId, ...verifiedPayment } = details;
  return verifiedPayment;
}
