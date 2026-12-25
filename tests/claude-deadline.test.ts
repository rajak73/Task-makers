import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { CLAUDE_DEADLINE_MS, callClaude } from "@/lib/ai/claude";
import { HttpError } from "@/lib/http";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("a Claude call that never answers ends as ai_timeout inside the route's 300 s limit", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  // An API that accepts the connection and never responds; it only gives up when the request is aborted.
  const fetch = vi.fn((_url: unknown, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
    }),
  );
  vi.stubGlobal("fetch", fetch);
  // Run the real deadline logic, compressed from 270 s to 50 ms.
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const deadline = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(50));

  const err = await callClaude({ system: "s", text: "t", schema: z.object({ answer: z.string() }) }).catch((e) => e);

  expect(deadline).toHaveBeenCalledWith(CLAUDE_DEADLINE_MS);
  expect(CLAUDE_DEADLINE_MS).toBeLessThan(300_000);
  expect(err).toBeInstanceOf(HttpError);
  expect(err).toMatchObject({ status: 504, code: "ai_timeout" });
  expect(fetch).toHaveBeenCalledTimes(1); // aborted, not retried past the deadline
});
