import { describe, expect, test } from "vitest";
import nextConfig from "../next.config";

describe("security headers", () => {
  test("every route gets clickjacking, sniffing and referrer protection", async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === "/:path*");
    const get = (k: string) => all?.headers.find((h) => h.key === k)?.value;
    expect(get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(get("X-Frame-Options")).toBe("DENY");
    expect(get("X-Content-Type-Options")).toBe("nosniff");
    expect(get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
