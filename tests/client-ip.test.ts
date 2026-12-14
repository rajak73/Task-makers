import { afterEach, describe, expect, test } from "vitest";
import { clientIpFromHeaders, trustedProxyHops, UNKNOWN_IP } from "@/lib/client-ip";

const h = (v: Record<string, string>) => new Headers(v);

afterEach(() => {
  delete process.env.TRUSTED_PROXY_HOPS;
});

describe("client IP", () => {
  test("ignores a spoofed first X-Forwarded-For entry", () => {
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" }), 1)).toBe("203.0.113.7");
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.7, 10.0.0.2" }), 2)).toBe("203.0.113.7");
  });
  test("falls back to X-Real-IP, then to a shared bucket", () => {
    expect(clientIpFromHeaders(h({ "x-real-ip": "198.51.100.1" }), 1)).toBe("198.51.100.1");
    expect(clientIpFromHeaders(h({}), 1)).toBe(UNKNOWN_IP);
  });
  test("trusts no header when there is no proxy", () => {
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "1.2.3.4" }), 0)).toBe(UNKNOWN_IP);
  });
  test("reads TRUSTED_PROXY_HOPS, defaulting to 1 on bad values", () => {
    expect(trustedProxyHops()).toBe(1);
    process.env.TRUSTED_PROXY_HOPS = "2";
    expect(trustedProxyHops()).toBe(2);
    process.env.TRUSTED_PROXY_HOPS = "lots";
    expect(trustedProxyHops()).toBe(1);
  });
});
