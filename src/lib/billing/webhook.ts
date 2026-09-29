import { createHash } from "node:crypto";
import { verifyWebhookSignature } from "./razorpay-signature";
import type { BillingStore } from "./store";

type PaymentEntity = {
  id: string;
  order_id: string | null;
  amount: number;
  status: string;
  error_description?: string | null;
};

type RazorpayWebhookEvent = {
  event: string;
  payload?: {
    payment?: { entity: PaymentEntity };
    order?: { entity: { id: string; amount_paid?: number; amount?: number } };
  };
};

export type WebhookOutcome = { status: number; body: { ok: boolean; result: string } };

/**
 * Process a Razorpay webhook delivery.
 *
 * - The signature is verified over the RAW body before anything is parsed.
 * - Idempotent: a delivery id that was already processed is acknowledged
 *   without side effects, and credit grants are themselves idempotent per
 *   order in the database, so retries can never grant credits twice.
 * - Returns 2xx for anything that should not be retried (including events we
 *   ignore) and 5xx only for transient failures, so Razorpay retries those.
 */
export async function processRazorpayWebhook(opts: {
  rawBody: string;
  signature: string | null;
  eventId: string | null;
  secret: string;
  store: BillingStore;
}): Promise<WebhookOutcome> {
  const { rawBody, signature, secret, store } = opts;

  if (!verifyWebhookSignature({ rawBody, signature, webhookSecret: secret })) {
    return { status: 400, body: { ok: false, result: "invalid_signature" } };
  }

  let event: RazorpayWebhookEvent;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { ok: false, result: "invalid_json" } };
  }

  const eventId = opts.eventId || `body:${createHash("sha256").update(rawBody).digest("hex")}`;

  // Apply first, then record the delivery id. Applying is idempotent (grants
  // are keyed by order in the database), so re-applying a retried delivery is
  // a no-op, and a transient failure before recording is simply retried by
  // Razorpay instead of being marked done without taking effect.
  try {
    const result = await applyEvent(store, event);
    const isNew = await store.recordWebhookEvent(eventId, event.event);
    return { status: 200, body: { ok: true, result: isNew ? result : "duplicate_event" } };
  } catch (err) {
    console.error("Webhook processing failed", err);
    return { status: 500, body: { ok: false, result: "processing_error" } };
  }
}

async function applyEvent(store: BillingStore, event: RazorpayWebhookEvent): Promise<string> {
  const payment = event.payload?.payment?.entity;
  switch (event.event) {
    case "payment.captured":
    case "order.paid": {
      const orderId = payment?.order_id ?? event.payload?.order?.entity.id;
      if (!payment || !orderId) return "ignored_missing_payment";
      return store.grantPayment(orderId, payment.id, null, payment.amount);
    }
    case "payment.failed": {
      if (!payment?.order_id) return "ignored_missing_order";
      return store.markPaymentStatus(payment.order_id, "failed", payment.error_description ?? "Payment failed");
    }
    default:
      return "ignored_event";
  }
}
