import Link from "next/link";
import { Alert } from "@/components/Alert";
import { BuyCreditsButton } from "@/components/billing/BuyCreditsButton";
import { ACTION_COSTS, ACTION_LABELS, CREDIT_PACKS, FREE_TIER_CREDITS, PRICING_IS_DEMO, formatInr, type AiAction } from "@/config/billing";
import { getSessionUser } from "@/lib/auth/session";
import { isRazorpayConfigured } from "@/lib/env";

export const metadata = { title: "Pricing · Task Studio" };

export default async function PricingPage() {
  const user = await getSessionUser();
  const paymentsReady = isRazorpayConfigured();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10">
      <div>
        <h1 className="text-2xl font-semibold">Credits &amp; pricing</h1>
        <p className="mt-1 text-sm text-muted">One-time credit packs. No subscription. Credits are only used when an AI request succeeds.</p>
      </div>

      {PRICING_IS_DEMO && (
        <Alert kind="warning" title="Test / demo pricing">
          These packs and prices are sample configuration for Razorpay <strong>test mode</strong>. They are not final production pricing, and no
          real money is charged. Use Razorpay test cards to try the checkout.
        </Alert>
      )}
      {!paymentsReady && <Alert kind="info">Payments are not configured on this server yet (see README → Razorpay).</Alert>}

      <div className="grid gap-4 md:grid-cols-4">
        <div className="card flex flex-col gap-3 p-5">
          <h2 className="font-semibold">Free tier</h2>
          <p className="text-3xl font-semibold">{formatInr(0)}</p>
          <p className="text-sm text-muted">{FREE_TIER_CREDITS} credits once, on sign-up.</p>
          {!user && (
            <Link href="/signup" className="btn-secondary mt-auto">
              Sign up free
            </Link>
          )}
        </div>
        {CREDIT_PACKS.map((pack) => (
          <div key={pack.id} className="card flex flex-col gap-3 p-5">
            <h2 className="font-semibold">{pack.name}</h2>
            <p className="text-3xl font-semibold">{formatInr(pack.pricePaise)}</p>
            <p className="text-sm">
              <strong>{pack.credits}</strong> credits{" "}
              <span className="text-muted">({formatInr(Math.round(pack.pricePaise / pack.credits))}/credit)</span>
            </p>
            <p className="text-sm text-muted">{pack.description}</p>
            <div className="mt-auto">
              {user ? (
                <BuyCreditsButton packId={pack.id} label={`Buy ${pack.credits} credits`} disabled={!paymentsReady} />
              ) : (
                <Link href="/login?next=/pricing" className="btn-secondary w-full">
                  Sign in to buy
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>

      <section className="card p-5">
        <h2 className="font-semibold">Credit cost per action</h2>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {(Object.keys(ACTION_COSTS) as AiAction[]).map((a) => (
              <tr key={a} className="border-t border-border first:border-0">
                <td className="py-2">{ACTION_LABELS[a]}</td>
                <td className="py-2 text-right font-mono">{ACTION_COSTS[a]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted">Failed, refused or timed-out requests are not charged. Manual drafting and editing is always free.</p>
      </section>
    </div>
  );
}
