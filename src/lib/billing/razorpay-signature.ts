import { createHmac, timingSafeEqual } from "node:crypto";

function hmacHex(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function safeEqualHex(expected: string, received: string): boolean {
  if (!/^[0-9a-f]+$/i.test(received)) return false;
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(received, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Verify the signature Razorpay Standard Checkout returns to the browser.
 * signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)
 */
export function verifyCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const { orderId, paymentId, signature, keySecret } = params;
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  return safeEqualHex(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}

/**
 * Verify a webhook delivery. Must be computed over the RAW request body,
 * exactly as received — never over re-serialized JSON.
 */
export function verifyWebhookSignature(params: {
  rawBody: string;
  signature: string | null;
  webhookSecret: string;
}): boolean {
  const { rawBody, signature, webhookSecret } = params;
  if (!signature || !webhookSecret) return false;
  return safeEqualHex(hmacHex(webhookSecret, rawBody), signature);
}

/** Test helper / documentation of the scheme: sign a payload. */
export function signPayload(secret: string, payload: string): string {
  return hmacHex(secret, payload);
}
