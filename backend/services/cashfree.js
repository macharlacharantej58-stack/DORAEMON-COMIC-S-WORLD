import { env } from "../config/env.js";

const API_VERSION = "2026-01-01";

function integrationError(message, status = 502) {
  return Object.assign(new Error(message), { status, expose: true });
}

function apiBaseUrl() {
  if (env.cashfreeEnvironment === "sandbox") return "https://sandbox.cashfree.com/pg";
  if (env.cashfreeEnvironment === "production") return "https://api.cashfree.com/pg";
  throw integrationError("CASHFREE_ENVIRONMENT must be production or sandbox", 503);
}

async function cashfreeGet(resource) {
  if (!env.cashfreeClientId || !env.cashfreeClientSecret) {
    throw integrationError("Cashfree API credentials are not configured", 503);
  }
  let response;
  try {
    response = await fetch(`${apiBaseUrl()}${resource}`, {
      headers: {
        "x-api-version": API_VERSION,
        "x-client-id": env.cashfreeClientId,
        "x-client-secret": env.cashfreeClientSecret,
        Accept: "application/json",
      },
    });
  } catch (error) {
    throw integrationError(`Unable to connect to the Cashfree API: ${error.message}`);
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw integrationError(`Cashfree returned an invalid response (HTTP ${response.status})`);
  }
  if (!response.ok) {
    const message = typeof body?.message === "string" ? body.message : `Cashfree API request failed (HTTP ${response.status})`;
    throw integrationError(message);
  }
  return body;
}

async function getPaidLinkOrders() {
  if (!env.cashfreePlatformLinkId) {
    throw integrationError("CASHFREE_PLATFORM_LINK_ID is not configured", 503);
  }
  const result = await cashfreeGet(`/links/${encodeURIComponent(env.cashfreePlatformLinkId)}/orders?status=PAID`);
  const orders = Array.isArray(result) ? result : result?.orders;
  if (!Array.isArray(orders)) throw integrationError("Cashfree returned an invalid payment-link orders response");
  return orders;
}

function paymentLinkOrderMatches(order, orderId, email) {
  return typeof orderId === "string"
    && orderId.length > 0
    && order?.order_id === orderId
    && order.order_status === "PAID"
    && Number(order.order_amount) === 1
    && order.order_currency === "INR"
    && (!order.link_id || order.link_id === env.cashfreePlatformLinkId)
    && typeof order.customer_details?.customer_email === "string"
    && order.customer_details.customer_email.trim().toLowerCase() === email;
}

async function verifyPaymentForOrder(orderId, expectedEmail, expectedTransactionId, linkOrders) {
  const listedOrder = linkOrders.find((order) => order?.order_id === orderId);
  if (!listedOrder) return null;

  const [order, payments] = await Promise.all([
    cashfreeGet(`/orders/${encodeURIComponent(orderId)}`),
    cashfreeGet(`/orders/${encodeURIComponent(orderId)}/payments`),
  ]);
  const customerEmail = order.customer_details?.customer_email?.trim().toLowerCase();
  if (
    order.order_id !== orderId
    || order.order_status !== "PAID"
    || Number(order.order_amount) !== 1
    || order.order_currency !== "INR"
    || !customerEmail
    || (expectedEmail && customerEmail !== expectedEmail)
    || !paymentLinkOrderMatches(listedOrder, orderId, customerEmail)
  ) return null;

  const successfulPayments = (Array.isArray(payments) ? payments : payments?.payments || [])
    .filter((payment) => payment?.order_id === orderId
      && payment.payment_status === "SUCCESS"
      && payment.payment_currency === "INR"
      && Number(payment.payment_amount) === 1
      && (typeof payment.cf_payment_id === "string" || typeof payment.cf_payment_id === "number"))
    .filter((payment) => !expectedTransactionId || String(payment.cf_payment_id) === String(expectedTransactionId))
    .sort((left, right) => new Date(right.payment_completion_time || right.payment_time || 0) - new Date(left.payment_completion_time || left.payment_time || 0));
  const successfulPayment = successfulPayments[0];
  if (!successfulPayment) return null;

  const verifiedAt = new Date(successfulPayment.payment_completion_time || successfulPayment.payment_time || order.created_at);
  return {
    orderId,
    transactionId: String(successfulPayment.cf_payment_id),
    customerEmail,
    status: "paid",
    ...(Number.isNaN(verifiedAt.getTime()) ? {} : { verifiedAt }),
  };
}

export async function verifyCashfreePlatformPayment({ orderId, email, transactionId }) {
  const expectedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const linkOrders = await getPaidLinkOrders();
  return verifyPaymentForOrder(orderId, expectedEmail, transactionId, linkOrders);
}

export async function findCashfreePlatformPayment(email) {
  const expectedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!expectedEmail) return null;
  const linkOrders = await getPaidLinkOrders();
  const candidates = linkOrders
    .filter((order) => paymentLinkOrderMatches(order, order.order_id, expectedEmail))
    .sort((left, right) => new Date(right.created_at || 0) - new Date(left.created_at || 0))
    .slice(0, 10);

  for (const order of candidates) {
    const payment = await verifyPaymentForOrder(order.order_id, expectedEmail, undefined, linkOrders);
    if (payment) return payment;
  }
  return null;
}
