import { CURRENCY, getPack } from "@/config/billing";
import { getAccount, requireApiUser } from "@/lib/auth/session";
import { createRazorpayOrder } from "@/lib/billing/razorpay";
import { getBillingStore } from "@/lib/billing/server";
import { razorpayEnv, RazorpayConfigError } from "@/lib/env";
import { errorResponse, HttpError } from "@/lib/http";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { CreateOrderRequest } from "@/lib/validation/requests";

/**
 * Create a Razorpay order for a credit pack. The browser only sends a pack id;
 * the amount, currency and credit quantity come from server config.
 */
export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const limit = checkRateLimit(`pay:${user.id}`, RATE_LIMITS.payment);
    if (!limit.ok) throw new HttpError(429, "Too many payment attempts. Please wait a minute.", "rate_limited");

    const parsed = CreateOrderRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "Invalid request.", "invalid_input");
    const pack = getPack(parsed.data.packId);
    if (!pack) throw new HttpError(400, "Unknown credit pack.", "unknown_pack");

    let env;
    try {
      env = razorpayEnv();
    } catch (err) {
      if (err instanceof RazorpayConfigError) throw new HttpError(503, err.message, "payments_not_configured");
      throw err;
    }

    await getAccount(user);
    const order = await createRazorpayOrder(env, {
      amountPaise: pack.pricePaise,
      currency: CURRENCY,
      receipt: `u${user.id.slice(0, 8)}-${Date.now()}`,
      notes: { user_id: user.id, pack_id: pack.id },
    });
    await getBillingStore().createPayment({
      userId: user.id,
      packId: pack.id,
      credits: pack.credits,
      amountPaise: pack.pricePaise,
      currency: CURRENCY,
      orderId: order.id,
    });

    return Response.json({
      orderId: order.id,
      amount: pack.pricePaise,
      currency: CURRENCY,
      keyId: env.keyId, // publishable key id; the secret never leaves the server
      packName: pack.name,
      credits: pack.credits,
      email: user.email ?? "",
    });
  } catch (err) {
    return errorResponse(err);
  }
}
