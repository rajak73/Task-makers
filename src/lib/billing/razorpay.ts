import "server-only";
import type { RazorpayEnv } from "@/lib/env";
import { HttpError } from "@/lib/http";

export type RazorpayOrder = { id: string; amount: number; currency: string; status: string };

/** Create an order via the Razorpay Orders API (server-side only). */
export async function createRazorpayOrder(
  env: RazorpayEnv,
  params: { amountPaise: number; currency: string; receipt: string; notes: Record<string, string> },
): Promise<RazorpayOrder> {
  const auth = Buffer.from(`${env.keyId}:${env.keySecret}`).toString("base64");
  let res: Response;
  try {
    res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: params.currency,
        receipt: params.receipt.slice(0, 40),
        notes: params.notes,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new HttpError(502, "Could not reach Razorpay. Please try again.", "payment_gateway_unreachable");
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("Razorpay order creation failed", res.status, body.slice(0, 500));
    throw new HttpError(502, "Razorpay could not create the order. Please try again.", "payment_order_failed");
  }
  return (await res.json()) as RazorpayOrder;
}
