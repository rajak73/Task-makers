/**
 * Environment access. Server-only secrets are read lazily inside functions so
 * that importing this module never leaks them into client bundles
 * (Next.js only inlines NEXT_PUBLIC_* variables).
 */

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function supabasePublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return { url, anonKey };
}

export function supabaseServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  return key;
}

export function isAnthropicConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export type RazorpayEnv = { keyId: string; keySecret: string; webhookSecret: string | undefined };

export class RazorpayConfigError extends Error {}

/**
 * Razorpay keys. This MVP runs in TEST MODE ONLY: live keys (rzp_live_…) are
 * rejected so no real charge can ever be created.
 */
export function razorpayEnv(): RazorpayEnv {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new RazorpayConfigError("Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (test mode).");
  }
  if (!keyId.startsWith("rzp_test_")) {
    throw new RazorpayConfigError("Only Razorpay TEST keys (rzp_test_…) are allowed in this MVP.");
  }
  return { keyId, keySecret, webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || undefined };
}

export function isRazorpayConfigured(): boolean {
  try {
    razorpayEnv();
    return true;
  } catch {
    return false;
  }
}

export function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "http://localhost:3000";
}

export function isGoogleAuthEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true";
}
