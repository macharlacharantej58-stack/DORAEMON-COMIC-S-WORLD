import crypto from "node:crypto";

const ENTRY_LINK_ORIGIN = "https://payments.cashfree.com";
const ENTRY_LINK_PATH = "/links/pbes4uq3gpr0_e9H4";

export function verifyCashfreeWebhookSignature(rawBody, signature, timestamp, secret) {
  if (!Buffer.isBuffer(rawBody) || !signature || !timestamp || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody.toString("utf8")}`).digest();
  const provided = Buffer.from(signature, "base64");
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

function amountInPaise(value) {
  const match = String(value).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
}

export function getVerifiedCashfreeEntryPayment(event) {
  const data = event?.data;
  let linkUrl;
  try {
    linkUrl = new URL(data?.link_url);
  } catch {
    return null;
  }

  const transactionId = data?.order?.transaction_id;
  const customerEmail = data?.customer_details?.customer_email;
  if (
    event.type !== "PAYMENT_LINK_EVENT"
    || linkUrl.origin !== ENTRY_LINK_ORIGIN
    || linkUrl.pathname !== ENTRY_LINK_PATH
    || data.link_status !== "PAID"
    || data.link_currency !== "INR"
    || amountInPaise(data.link_amount) !== 100
    || amountInPaise(data.link_amount_paid) !== 100
    || data.order?.transaction_status !== "SUCCESS"
    || (typeof transactionId !== "string" && typeof transactionId !== "number")
    || !String(transactionId).trim()
  ) return null;

  return {
    orderId: String(data.order.order_id || ""),
    transactionId: String(transactionId),
    customerEmail: typeof customerEmail === "string" ? customerEmail.trim().toLowerCase() : "",
  };
}
