/** Route classification shared by the proxy and tests. */

export const PROTECTED_PREFIXES = ["/workspace", "/billing", "/account"] as const;
// Signed-in users are sent from these to /workspace. /forgot-password is not one of them:
// the account page's "Change password" button sends signed-in users there for a reset link.
export const AUTH_PAGES = ["/login", "/signup"] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => matchesPrefix(pathname, p));
}

export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.some((p) => matchesPrefix(pathname, p));
}

/**
 * Only allow same-origin relative redirect targets, to prevent open redirects
 * via ?next=https://evil.example.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/workspace"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
