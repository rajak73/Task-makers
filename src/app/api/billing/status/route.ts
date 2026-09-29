import { requireApiUser } from "@/lib/auth/session";
import { getBillingStore } from "@/lib/billing/server";
import { errorResponse, HttpError } from "@/lib/http";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { PaymentStatusRequest } from "@/lib/validation/requests";

/**
 * Record that checkout was dismissed (cancelled) or failed in the browser.
 * Only moves the caller's own pending order; a paid order is never downgraded.
 */
export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const limit = checkRateLimit(`pay:${user.id}`, RATE_LIMITS.payment);
    if (!limit.ok) throw new HttpError(429, "Too many payment attempts. Please wait a minute.", "rate_limited");

    const parsed = PaymentStatusRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "Invalid request.", "invalid_input");
    const { orderId, status, reason } = parsed.data;

    const result = await getBillingStore().markPaymentStatus(orderId, status, reason ?? null, user.id);
    if (result === "not_found" || result === "user_mismatch") {
      throw new HttpError(404, "Order not found for this account.", "order_not_found");
    }
    return Response.json({ result });
  } catch (err) {
    return errorResponse(err);
  }
}
