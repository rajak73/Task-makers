import { beforeEach, describe, expect, test, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { SqlBillingStore } from "@/lib/billing/store";
import { HttpError } from "@/lib/http";
import { resetRateLimits } from "@/lib/rate-limit";
import { SolveRequest } from "@/lib/validation/requests";
import { createTestDb, createUser } from "./db";

const USER = { id: "00000000-0000-4000-8000-0000000000d1", email: "d@example.com", email_confirmed_at: "2026-01-01" };
let currentUser: typeof USER | null = USER;
let db: PGlite;
let store: SqlBillingStore;

vi.mock("@/lib/auth/session", async () => {
  const { assertApiUser } = await import("@/lib/auth/guard");
  return {
    requireApiUser: async () => assertApiUser(currentUser),
    getAccount: async (u: { id: string; email: string }) => store.ensureProfile(u.id, u.email, 3),
  };
});
vi.mock("@/lib/billing/server", () => ({ getBillingStore: () => store }));

const { handleAiRequest } = await import("@/lib/ai/route-handler");

function req(body: unknown) {
  return new Request("http://localhost/api/ai/solve", { method: "POST", body: JSON.stringify(body) });
}
const validBody = (requestId = "req-solve-0001") => ({ requestId, problem: "A ball is dropped from 5 m. Find v.", subject: "physics" });
const okRun = async () => ({ data: { answer: "9.9 m/s" }, meta: { model: "claude-opus-5-5", inputTokens: 1, outputTokens: 1 } });

async function balance() {
  return (await db.query<{ credits: number }>("select credits from public.profiles where id = $1", [USER.id])).rows[0]?.credits;
}

beforeEach(async () => {
  resetRateLimits();
  currentUser = USER;
  ({ db, store } = await createTestDb());
  await createUser(db, USER.id);
});

describe("AI route pipeline", () => {
  test("401 when signed out, and the model is never called", async () => {
    currentUser = null;
    const run = vi.fn(okRun);
    const res = await handleAiRequest(req(validBody()), { action: "solve", schema: SolveRequest, run });
    expect(res.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  test("400 on invalid input without charging", async () => {
    const res = await handleAiRequest(req({ requestId: "req-solve-0002", problem: "", subject: "physics" }), {
      action: "solve", schema: SolveRequest, run: okRun,
    });
    expect(res.status).toBe(400);
  });

  test("400 on an invalid image", async () => {
    const body = { ...validBody(), image: { mediaType: "image/png", data: Buffer.from("not an image").toString("base64") } };
    const res = await handleAiRequest(req(body), { action: "solve", schema: SolveRequest, run: okRun });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_image");
  });

  test("success charges the action cost once", async () => {
    const res = await handleAiRequest(req(validBody()), { action: "solve", schema: SolveRequest, run: okRun });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.meta).toMatchObject({ charged: 2, balance: 1 });
    expect(await balance()).toBe(1);
  });

  test("if recording the charge fails after Claude answered, the user still gets the result", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const settle = vi.spyOn(store, "settleUsage").mockRejectedValue(new Error("db unavailable"));
    try {
      const res = await handleAiRequest(req(validBody("req-settle-01")), { action: "solve", schema: SolveRequest, run: okRun });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data).toEqual({ answer: "9.9 m/s" });
      expect(json.meta).toMatchObject({ charged: 2, balance: 1 });
      expect(settle).toHaveBeenCalledTimes(3); // first try + 2 retries
      // The hold stays pending; the stale-hold sweep refunds it later rather than over-charging.
      const usage = await db.query<{ status: string }>("select status from public.usage_events where request_id = 'req-settle-01'");
      expect(usage.rows[0].status).toBe("pending");
    } finally {
      settle.mockRestore();
      errors.mockRestore();
    }
  });

  test("the balance in the response comes from one profile check plus a plain read", async () => {
    const ensure = vi.spyOn(store, "ensureProfile");
    const res = await handleAiRequest(req(validBody("req-once-0001")), { action: "solve", schema: SolveRequest, run: okRun });
    expect(res.status).toBe(200);
    expect((await res.json()).meta.balance).toBe(1);
    expect(ensure).toHaveBeenCalledTimes(1);
    ensure.mockRestore();
  });

  test("a timed-out Claude call is not charged and its hold is released at once", async () => {
    const run = async () => {
      throw new HttpError(504, "timeout", "ai_timeout");
    };
    const res = await handleAiRequest(req(validBody("req-timeout-01")), { action: "solve", schema: SolveRequest, run });
    expect(res.status).toBe(504);
    expect((await res.json()).error.code).toBe("ai_timeout");
    expect(await balance()).toBe(3);
    const usage = await db.query<{ status: string }>("select status from public.usage_events where request_id = 'req-timeout-01'");
    expect(usage.rows[0].status).toBe("refunded");
  });

  test("resubmitting the same request id is rejected and not charged again", async () => {
    await handleAiRequest(req(validBody("req-dupe-0001")), { action: "solve", schema: SolveRequest, run: okRun });
    const res = await handleAiRequest(req(validBody("req-dupe-0001")), { action: "solve", schema: SolveRequest, run: okRun });
    expect(res.status).toBe(409);
    expect(await balance()).toBe(1);
  });

  test("402 when credits run out, and the model is never called", async () => {
    await handleAiRequest(req(validBody("req-a-000001")), { action: "solve", schema: SolveRequest, run: okRun });
    const run = vi.fn(okRun);
    const res = await handleAiRequest(req(validBody("req-b-000001")), { action: "solve", schema: SolveRequest, run });
    expect(res.status).toBe(402);
    expect(run).not.toHaveBeenCalled();
  });

  test("rate limits per user", async () => {
    let last: Response | undefined;
    for (let i = 0; i < 11; i++) {
      last = await handleAiRequest(req({ requestId: "x", problem: "", subject: "physics" }), { action: "solve", schema: SolveRequest, run: okRun });
    }
    expect(last!.status).toBe(429);
    expect(last!.headers.get("Retry-After")).toBeTruthy();
  });
});
