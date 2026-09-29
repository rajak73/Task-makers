import Link from "next/link";
import { getAccount, requirePageUser } from "@/lib/auth/session";

export const metadata = { title: "Account · Task Studio" };

export default async function AccountPage() {
  const user = await requirePageUser("/account");
  const account = await getAccount(user);
  const provider = (user.app_metadata?.provider as string | undefined) ?? "email";

  const rows: [string, string][] = [
    ["Email", user.email ?? "—"],
    ["Email verified", user.email_confirmed_at ? new Date(user.email_confirmed_at).toLocaleDateString("en-IN") : "Not yet"],
    ["Sign-in method", provider === "google" ? "Google" : "Email & password"],
    ["Member since", new Date(account.created_at).toLocaleDateString("en-IN")],
    ["Credits remaining", String(account.credits)],
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">Account</h1>
      <dl className="card divide-y divide-border">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-5 py-3 text-sm">
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Link href="/billing" className="btn-secondary">
          Billing history
        </Link>
        {provider !== "google" && (
          <Link href="/forgot-password" className="btn-secondary">
            Change password
          </Link>
        )}
        <form action="/auth/signout" method="post">
          <button type="submit" className="btn-secondary">
            Log out
          </button>
        </form>
      </div>
      <section className="card p-5 text-sm">
        <h2 className="font-semibold">What we store</h2>
        <p className="mt-1 text-muted">
          Your email, credit balance, payment records (Razorpay order/payment IDs, amount, status) and a usage log (action type, credits, time).
          Problem text, uploaded images and AI output are never stored. They are sent to Anthropic&apos;s Claude API for the request and then
          discarded by this app.
        </p>
      </section>
    </div>
  );
}
