"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Alert, Spinner } from "../Alert";
import { ApiError, notifyCreditsChanged, postJson } from "@/lib/client/api";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open(): void; on(event: "payment.failed", cb: (resp: { error?: { description?: string } }) => void): void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

type OrderResponse = { orderId: string; amount: number; currency: string; keyId: string; packName: string; credits: number; email: string };
type State =
  | { kind: "idle" }
  | { kind: "creating" }
  | { kind: "pending" }
  | { kind: "verifying" }
  | { kind: "success"; credits: number; balance: number }
  | { kind: "failed"; message: string }
  | { kind: "cancelled" }
  | { kind: "error"; message: string };

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SRC}"]`);
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("Could not load Razorpay Checkout.")), { once: true });
    if (!existing) {
      script.src = CHECKOUT_SRC;
      script.async = true;
      document.body.appendChild(script);
    }
  });
}

export function BuyCreditsButton({ packId, label, disabled }: { packId: string; label: string; disabled?: boolean }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const router = useRouter();
  const failedRef = useRef(false);
  const busy = state.kind === "creating" || state.kind === "pending" || state.kind === "verifying";

  async function buy() {
    if (busy) return;
    failedRef.current = false;
    setState({ kind: "creating" });
    let order: OrderResponse;
    try {
      await loadCheckout();
      order = await postJson<OrderResponse>("/api/billing/orders", { packId });
    } catch (err) {
      setState({ kind: "error", message: err instanceof Error ? err.message : "Could not start checkout." });
      return;
    }

    const rzp = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: "Math & Physics Task Studio",
      description: `${order.packName} — ${order.credits} credits (TEST MODE)`,
      prefill: { email: order.email },
      theme: { color: "#1f5fd1" },
      handler: async (resp: RazorpayResponse) => {
        setState({ kind: "verifying" });
        try {
          const res = await postJson<{ balance: number }>("/api/billing/verify", resp);
          notifyCreditsChanged(res.balance);
          setState({ kind: "success", credits: order.credits, balance: res.balance });
          router.refresh();
        } catch (err) {
          setState({
            kind: "error",
            message:
              (err instanceof ApiError ? err.message : "Verification failed.") +
              " If you were charged, credits are added automatically once Razorpay confirms the payment.",
          });
        }
      },
      modal: {
        ondismiss: () => {
          if (failedRef.current) return;
          setState({ kind: "cancelled" });
          void postJson("/api/billing/status", { orderId: order.orderId, status: "cancelled" }).catch(() => {});
        },
      },
    });
    rzp.on("payment.failed", (resp) => {
      failedRef.current = true;
      const reason = resp.error?.description ?? "Payment failed.";
      setState({ kind: "failed", message: reason });
      void postJson("/api/billing/status", { orderId: order.orderId, status: "failed", reason }).catch(() => {});
    });
    setState({ kind: "pending" });
    rzp.open();
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn-primary w-full" onClick={buy} disabled={disabled || busy}>
        {state.kind === "creating" ? <Spinner label="Starting checkout…" /> : state.kind === "verifying" ? <Spinner label="Confirming payment…" /> : label}
      </button>
      <div aria-live="polite">
        {state.kind === "pending" && <p className="text-xs text-muted">Payment pending — complete it in the Razorpay window.</p>}
        {state.kind === "success" && (
          <Alert kind="success" title="Payment successful">
            {state.credits} credits added. Balance: {state.balance}.
          </Alert>
        )}
        {state.kind === "failed" && (
          <Alert kind="error" title="Payment failed">
            {state.message} No credits were added. You can try again.
          </Alert>
        )}
        {state.kind === "cancelled" && <Alert kind="warning">Payment cancelled. No charge was made.</Alert>}
        {state.kind === "error" && <Alert kind="error">{state.message}</Alert>}
      </div>
    </div>
  );
}
