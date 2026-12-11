import "server-only";
import type { z } from "zod";
import type { AiAction } from "@/config/billing";
import { requireApiUser, getAccount } from "@/lib/auth/session";
import { DuplicateRequestError, InsufficientCreditsError, runChargedAction } from "@/lib/billing/credits";
import { getBillingStore } from "@/lib/billing/server";
import { errorResponse, HttpError } from "@/lib/http";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { ImageValidationError, validateImage, type ValidImage } from "@/lib/validation/image";
import { formatZodError } from "@/lib/validation/requests";
import type { ClaudeCallMeta } from "./claude";

type ImageField = { image?: { mediaType: string; data: string } | null };

/**
 * Shared pipeline for AI endpoints:
 * auth → rate limit → input validation → image validation → credit hold →
 * Claude call → settle (charge on success, refund on failure).
 * Nothing from the request (prompt text or image) is persisted.
 */
export async function handleAiRequest<S extends z.ZodType<ImageField & { requestId: string }>, R>(
  request: Request,
  opts: {
    action: AiAction;
    schema: S;
    run: (input: z.infer<S>, image: ValidImage | null) => Promise<{ data: R; meta: ClaudeCallMeta }>;
  },
): Promise<Response> {
  try {
    const user = await requireApiUser();

    const limit = checkRateLimit(`ai:${user.id}`, RATE_LIMITS.ai);
    if (!limit.ok) {
      throw new HttpError(429, `Too many AI requests. Try again in ${limit.retryAfterSec}s.`, "rate_limited", {
        "Retry-After": String(limit.retryAfterSec),
      });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400, "Request body must be JSON.", "invalid_json");
    }
    const parsed = opts.schema.safeParse(body);
    if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error), "invalid_input");
    const input = parsed.data;

    let image: ValidImage | null = null;
    if (input.image) {
      try {
        image = validateImage(input.image);
      } catch (err) {
        if (err instanceof ImageValidationError) throw new HttpError(400, err.message, "invalid_image");
        throw err;
      }
    }

    const account = await getAccount(user); // make sure the profile (and free credits) exist
    const store = getBillingStore();
    let outcome;
    try {
      outcome = await runChargedAction({
        store,
        userId: user.id,
        requestId: input.requestId,
        action: opts.action,
        run: () => opts.run(input, image),
      });
    } catch (err) {
      if (err instanceof InsufficientCreditsError) throw new HttpError(402, err.message, "insufficient_credits");
      if (err instanceof DuplicateRequestError) throw new HttpError(409, err.message, "duplicate_request");
      throw err;
    }

    // A plain read, not a second ensure_profile call. If it fails, estimate from the balance we
    // read before the hold; the result itself must still reach the user.
    const balance = await store.getCredits(user.id).catch((err) => {
      console.error("Failed to read balance after AI action", err);
      return null;
    });
    return Response.json({
      data: outcome.result.data,
      meta: { ...outcome.result.meta, charged: outcome.charged, balance: balance ?? Math.max(0, account.credits - outcome.charged) },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
