import Link from "next/link";
import { getAccount, getSessionUser } from "@/lib/auth/session";
import { UserMenu } from "./UserMenu";

export async function SiteHeader() {
  const user = await getSessionUser();
  let credits: number | null = null;
  if (user) {
    try {
      credits = (await getAccount(user)).credits;
    } catch (err) {
      console.error("Could not load account", err);
    }
  }

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-semibold tracking-tight">
            Task Studio
            <span className="ml-2 hidden text-xs font-normal text-muted sm:inline">math &amp; physics</span>
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-4 text-sm sm:flex">
            {user && (
              <>
                <Link href="/workspace/solve" className="hover:underline">
                  Solve
                </Link>
                <Link href="/workspace/eval" className="hover:underline">
                  Evaluation tasks
                </Link>
              </>
            )}
            <Link href="/pricing" className="hover:underline">
              Pricing
            </Link>
          </nav>
        </div>
        {user ? (
          <UserMenu email={user.email ?? ""} initialCredits={credits} />
        ) : (
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn-ghost">
              Sign in
            </Link>
            <Link href="/signup" className="btn-primary">
              Sign up
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
