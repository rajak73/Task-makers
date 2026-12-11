/**
 * Simple in-memory sliding-window rate limiter.
 *
 * Limits are per server instance. For multi-instance deployments, replace the
 * Map with a shared store (e.g. Redis/Upstash) behind the same interface.
 */

type Bucket = { hits: number[]; windowMs: number };
const buckets = new Map<string, Bucket>();

export type RateLimitRule = { limit: number; windowMs: number };

export const RATE_LIMITS = {
  ai: { limit: 10, windowMs: 60_000 },
  payment: { limit: 20, windowMs: 60_000 },
  webhook: { limit: 120, windowMs: 60_000 },
} satisfies Record<string, RateLimitRule>;

export function checkRateLimit(key: string, rule: RateLimitRule, now = Date.now()): { ok: boolean; retryAfterSec: number } {
  const bucket = buckets.get(key) ?? { hits: [], windowMs: rule.windowMs };
  bucket.windowMs = rule.windowMs;
  bucket.hits = bucket.hits.filter((t) => now - t < rule.windowMs);
  if (bucket.hits.length >= rule.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((rule.windowMs - (now - bucket.hits[0])) / 1000));
    buckets.set(key, bucket);
    return { ok: false, retryAfterSec };
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);
  if (buckets.size > 10_000) {
    // Opportunistic cleanup of idle keys, each judged by its own rule's window.
    for (const [k, b] of buckets) if (b.hits.every((t) => now - t >= b.windowMs)) buckets.delete(k);
  }
  return { ok: true, retryAfterSec: 0 };
}

export function resetRateLimits() {
  buckets.clear();
}
