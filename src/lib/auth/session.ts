import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { User } from "@supabase/supabase-js";
import { FREE_TIER_CREDITS } from "@/config/billing";
import { getBillingStore } from "@/lib/billing/server";
import type { ProfileRow } from "@/lib/billing/store";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { assertApiUser } from "./guard";

/** The verified user for this request, or null. Uses getUser() (server-validated JWT). */
export async function getSessionUser(): Promise<User | null> {
  await connection(); // always per-request, even when auth is not configured
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

/** For API routes: throws a 401/403 HttpError unless signed in and verified. */
export async function requireApiUser(): Promise<User> {
  const user = await getSessionUser();
  assertApiUser(user);
  return user as User;
}

/** For protected pages: redirects to /login when signed out. */
export async function requirePageUser(nextPath: string): Promise<User> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

/** Ensure the profile exists (grants free-tier credits once) and return it. */
export async function getAccount(user: User): Promise<ProfileRow> {
  return getBillingStore().ensureProfile(user.id, user.email ?? null, FREE_TIER_CREDITS);
}
