import { getBillingStore } from "@/lib/billing/server";
import { processRazorpayWebhook } from "@/lib/billing/webhook";
import { jsonError } from "@/lib/http";
import { clientIpFromHeaders } from "@/lib/client-ip";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";

/**
 * Razorpay webhook endpoint. Configure in the Razorpay dashboard (test mode)
 * with events payment.captured, order.paid and payment.failed.
 */
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return jsonError(503, "Webhook secret not configured.", "webhook_not_configured");

  const ip = clientIpFromHeaders(request.headers); // never the client-controlled first X-Forwarded-For entry
  if (!checkRateLimit(`webhook:${ip}`, RATE_LIMITS.webhook).ok) {
    return jsonError(429, "Too many requests.", "rate_limited");
  }

  // Read the raw body exactly as sent — the signature is computed over it.
  const rawBody = await request.text();
  const outcome = await processRazorpayWebhook({
    rawBody,
    signature: request.headers.get("x-razorpay-signature"),
    eventId: request.headers.get("x-razorpay-event-id"),
    secret,
    store: getBillingStore(),
  });
  return Response.json(outcome.body, { status: outcome.status });
}
