/**
 * Picks the client IP from proxy headers without trusting anything the client
 * can write. Each proxy *appends* the address it saw to X-Forwarded-For, so the
 * only trustworthy entries are the last `TRUSTED_PROXY_HOPS` ones (one per proxy
 * in front of the app). The first entry is whatever the client sent.
 *
 *   TRUSTED_PROXY_HOPS=1 (default): Vercel, or one reverse proxy.
 *   TRUSTED_PROXY_HOPS=2: e.g. Cloudflare -> Nginx -> app.
 *   TRUSTED_PROXY_HOPS=0: no proxy; forwarded headers are ignored entirely.
 */
type HeaderReader = { get(name: string): string | null };

export const UNKNOWN_IP = "unknown";

export function trustedProxyHops(): number {
  const raw = Number(process.env.TRUSTED_PROXY_HOPS ?? "1");
  return Number.isInteger(raw) && raw >= 0 && raw <= 10 ? raw : 1;
}

export function clientIpFromHeaders(h: HeaderReader, hops = trustedProxyHops()): string {
  if (hops <= 0) return UNKNOWN_IP;
  const chain = (h.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (chain.length > 0) return chain[Math.max(0, chain.length - hops)];
  return h.get("x-real-ip")?.trim() || UNKNOWN_IP;
}
