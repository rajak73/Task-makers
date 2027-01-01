import { afterEach, describe, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { assertApiUser } from "@/lib/auth/guard";
import { isAuthPage, isProtectedPath, safeNextPath } from "@/lib/auth/routes";
import { HttpError } from "@/lib/http";

let mockUser: { id: string } | null = null;
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: mockUser } }) } }),
}));

describe("assertApiUser", () => {
  test("rejects anonymous callers with 401", () => {
    try {
      assertApiUser(null);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(HttpError);
      expect((err as HttpError).status).toBe(401);
    }
  });
  test("rejects unverified email with 403", () => {
    expect(() => assertApiUser({ id: "u", email_confirmed_at: null })).toThrow(/verify your email/);
  });
  test("accepts a verified user", () => {
    expect(assertApiUser({ id: "u", email_confirmed_at: "2026-01-01" }).id).toBe("u");
  });
});

describe("route classification", () => {
  test("protected paths", () => {
    for (const p of ["/workspace", "/workspace/solve", "/billing", "/account"]) expect(isProtectedPath(p)).toBe(true);
    for (const p of ["/", "/pricing", "/login", "/workspaces-public", "/billingx"]) expect(isProtectedPath(p)).toBe(false);
  });
  test("auth pages", () => {
    expect(isAuthPage("/login")).toBe(true);
    expect(isAuthPage("/reset-password")).toBe(false);
    expect(isAuthPage("/forgot-password")).toBe(false);
  });
  test("safeNextPath blocks open redirects", () => {
    expect(safeNextPath("/billing")).toBe("/billing");
    expect(safeNextPath("https://evil.example")).toBe("/workspace");
    expect(safeNextPath("//evil.example")).toBe("/workspace");
    expect(safeNextPath("/\\evil.example")).toBe("/workspace");
    expect(safeNextPath(null)).toBe("/workspace");
  });
});

describe("proxy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockUser = null;
  });

  async function run(path: string) {
    const { proxy } = await import("@/proxy");
    return proxy(new NextRequest(new URL(path, "http://localhost:3000")));
  }

  test("redirects signed-out users away from protected pages, preserving the target", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const res = await run("/billing?tab=history");
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("next")).toBe("/billing?tab=history");
  });

  test("lets signed-in users through", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    mockUser = { id: "u1" };
    const res = await run("/workspace");
    expect(res.headers.get("location")).toBeNull();
  });

  test("sends signed-in users from sign-in to the workspace, but lets them reach forgot-password", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    mockUser = { id: "u1" };
    const login = await run("/login");
    expect(new URL(login.headers.get("location")!).pathname).toBe("/workspace");
    const forgot = await run("/forgot-password");
    expect(forgot.headers.get("location")).toBeNull();
  });

  test("public pages stay public", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const res = await run("/pricing");
    expect(res.headers.get("location")).toBeNull();
  });

  test("protected pages are blocked when auth is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    const res = await run("/workspace");
    expect(new URL(res.headers.get("location")!).pathname).toBe("/login");
  });
});
