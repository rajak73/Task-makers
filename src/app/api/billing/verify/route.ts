import { getAccount, requireApiUser } from "@/lib/auth/session";
import { verifyCheckoutSignature } from "@/lib/billing/razorpay-signature";
import { getBillingStore } from "@/lib/billing/server";
import { razorpayEnv } from "@/lib/env";
import { errorResponse, HttpError } from "@/lib/http";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { VerifyPaymentRequest } from "@/lib/validation/requests";

/**
 * Called by the browser after Razorpay Checkout succeeds. Credits are granted
 * only if the HMAC signature verifies AND the order belongs to this user.
 * Granting is idempotent, so a webhook for the same order cannot double-grant.
 */
export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const limit = checkRateLimit(`pay:${user.id}`, RATE_LIMITS.payment);
    if (!limit.ok) throw new HttpError(429, "Too many payment attempts. Please wait a minute.", "rate_limited");

    const parsed = VerifyPaymentRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "Invalid payment confirmation.", "invalid_input");
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;

    const env = razorpayEnv();
    const valid = verifyCheckoutSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
      keySecret: env.keySecret,
    });
    if (!valid) throw new HttpError(400, "Payment signature could not be verified. No credits were added.", "invalid_signature");

    const result = await getBillingStore().grantPayment(razorpay_order_id, razorpay_payment_id, user.id);
    if (result === "not_found" || result === "user_mismatch") {
      throw new HttpError(404, "Order not found for this account.", "order_not_found");
    }
    if (result === "amount_mismatch") throw new HttpError(400, "Payment amount mismatch.", "amount_mismatch");

    const account = await getAccount(user);
    return Response.json({ status: "paid", result, balance: account.credits });
  } catch (err) {
    return errorResponse(err);
  }
}
