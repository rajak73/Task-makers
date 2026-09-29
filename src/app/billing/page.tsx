import Link from "next/link";
import { ACTION_LABELS, formatInr, type AiAction } from "@/config/billing";
import { getAccount, requirePageUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Billing · Task Studio" };

type PaymentRow = {
  id: string;
  pack_id: string;
  credits: number;
  amount_paise: number;
  status: "pending" | "paid" | "failed" | "cancelled";
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  failure_reason: string | null;
  created_at: string;
};
type UsageRow = { id: string; action: string; credits: number; status: "pending" | "completed" | "refunded"; created_at: string };

const STATUS_STYLE: Record<string, string> = {
  paid: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  completed: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  pending: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  failed: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  cancelled: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
  refunded: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
};

function Badge({ status }: { status: string }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status] ?? ""}`}>{status}</span>;
}

const fmtDate = (s: string) => new Date(s).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default async function BillingPage() {
  const user = await requirePageUser("/billing");
  const account = await getAccount(user);
  // Read with the user's own session: RLS guarantees only their rows are returned.
  const supabase = await createClient();
  const [{ data: payments }, { data: usage }] = await Promise.all([
    supabase.from("payments").select("*").order("created_at", { ascending: false }).limit(50),
    supabase.from("usage_events").select("id, action, credits, status, created_at").order("created_at", { ascending: false }).limit(50),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Billing</h1>
          <p className="text-sm text-muted">Payments run in Razorpay test mode.</p>
        </div>
        <div className="card flex items-center gap-4 px-5 py-3">
          <div>
            <p className="text-xs text-muted">Current balance</p>
            <p className="text-2xl font-semibold">{account.credits} credits</p>
          </div>
          <Link href="/pricing" className="btn-primary">
            Buy credits
          </Link>
        </div>
      </div>

      <section aria-labelledby="payments-title" className="card overflow-x-auto">
        <h2 id="payments-title" className="border-b border-border px-5 py-3 font-semibold">
          Payment history
        </h2>
        {!payments?.length ? (
          <p className="px-5 py-6 text-sm text-muted">No payments yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="px-5 py-2 font-medium">Date</th>
                <th className="px-5 py-2 font-medium">Pack</th>
                <th className="px-5 py-2 font-medium">Credits</th>
                <th className="px-5 py-2 font-medium">Amount</th>
                <th className="px-5 py-2 font-medium">Status</th>
                <th className="px-5 py-2 font-medium">Reference</th>
              </tr>
            </thead>
            <tbody>
              {(payments as PaymentRow[]).map((p) => (
                <tr key={p.id} className="border-t border-border align-top">
                  <td className="whitespace-nowrap px-5 py-2">{fmtDate(p.created_at)}</td>
                  <td className="px-5 py-2">{p.pack_id}</td>
                  <td className="px-5 py-2">{p.credits}</td>
                  <td className="px-5 py-2">{formatInr(p.amount_paise)}</td>
                  <td className="px-5 py-2">
                    <Badge status={p.status} />
                    {p.failure_reason && <p className="mt-1 text-xs text-muted">{p.failure_reason}</p>}
                  </td>
                  <td className="px-5 py-2 font-mono text-xs text-muted">
                    {p.razorpay_order_id}
                    {p.razorpay_payment_id && <br />}
                    {p.razorpay_payment_id}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section aria-labelledby="usage-title" className="card overflow-x-auto">
        <h2 id="usage-title" className="border-b border-border px-5 py-3 font-semibold">
          Credit usage
        </h2>
        {!usage?.length ? (
          <p className="px-5 py-6 text-sm text-muted">No usage yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="px-5 py-2 font-medium">Date</th>
                <th className="px-5 py-2 font-medium">Action</th>
                <th className="px-5 py-2 font-medium">Credits</th>
                <th className="px-5 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {(usage as UsageRow[]).map((u) => (
                <tr key={u.id} className="border-t border-border">
                  <td className="whitespace-nowrap px-5 py-2">{fmtDate(u.created_at)}</td>
                  <td className="px-5 py-2">{ACTION_LABELS[u.action as AiAction] ?? u.action}</td>
                  <td className="px-5 py-2">{u.status === "refunded" ? <s>{u.credits}</s> : u.credits}</td>
                  <td className="px-5 py-2">
                    <Badge status={u.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="border-t border-border px-5 py-2 text-xs text-muted">Refunded rows are failed requests; their credits were returned.</p>
      </section>
    </div>
  );
}
