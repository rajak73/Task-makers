import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { CLAUDE_EFFORT, CLAUDE_MODEL_ID as CLAUDE_MODEL } from "@/config/ai";
import { HttpError } from "@/lib/http";
import type { ValidImage } from "@/lib/validation/image";
/** Thinking counts toward max_tokens; leave room for it plus the answer. */
const MAX_TOKENS = 32_000;
/**
 * Every AI route has `maxDuration = 300` s. Stop the call, SDK retries included, well before that,
 * so the route can still refund the credit hold and return a clear error instead of being killed.
 */
export const CLAUDE_DEADLINE_MS = 270_000;

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new HttpError(
      503,
      "The AI assistant is not configured. Set ANTHROPIC_API_KEY on the server (see README). You can still draft and edit manually.",
      "ai_not_configured",
    );
  }
  client ??= new Anthropic();
  return client;
}

/**
 * Server-side refusal fallback (Anthropic-hosted, `fallbacks: "default"`): if
 * a safety classifier declines a request, the API retries it on Anthropic's
 * recommended fallback Claude model. The model that actually answered is
 * returned and shown to the user. Set CLAUDE_REFUSAL_FALLBACK=off to disable.
 */
function fallbackEnabled() {
  return process.env.CLAUDE_REFUSAL_FALLBACK !== "off";
}

export type ClaudeCallMeta = { model: string; inputTokens: number; outputTokens: number };

export async function callClaude<S extends z.ZodType>(opts: {
  system: string;
  text: string;
  image?: ValidImage | null;
  schema: S;
}): Promise<{ data: z.infer<S>; meta: ClaudeCallMeta }> {
  const anthropic = getClient();
  const format = zodOutputFormat(opts.schema);

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (opts.image) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: opts.image.mediaType, data: opts.image.data },
    });
  }
  content.push({ type: "text", text: opts.text });

  let message: Anthropic.Beta.BetaMessage;
  try {
    const stream = anthropic.beta.messages.stream(
      {
        model: CLAUDE_MODEL,
        max_tokens: MAX_TOKENS,
        thinking: { type: "adaptive" },
        output_config: { effort: CLAUDE_EFFORT, format },
        system: opts.system,
        messages: [{ role: "user", content }],
        ...(fallbackEnabled() ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      },
      { signal: AbortSignal.timeout(CLAUDE_DEADLINE_MS) },
    );
    message = await stream.finalMessage();
  } catch (err) {
    throw mapAnthropicError(err);
  }

  if (message.stop_reason === "refusal") {
    throw new HttpError(
      422,
      "Claude declined this request. Try rephrasing the problem. You were not charged.",
      "ai_refusal",
    );
  }
  if (message.stop_reason === "max_tokens") {
    throw new HttpError(
      502,
      "Claude's response was cut off before it finished. Try splitting the problem into smaller parts. You were not charged.",
      "ai_truncated",
    );
  }

  const text = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  let data: z.infer<S>;
  try {
    data = format.parse(text);
  } catch {
    throw new HttpError(502, "Claude returned a response in an unexpected format. Please try again. You were not charged.", "ai_bad_output");
  }

  return {
    data,
    meta: {
      model: message.model,
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
    },
  };
}

export function mapAnthropicError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (err instanceof Anthropic.APIConnectionTimeoutError || err instanceof Anthropic.APIUserAbortError) {
    return new HttpError(504, "Claude took too long to respond. Please try again. You were not charged.", "ai_timeout");
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new HttpError(502, "Could not reach the Claude API. Check your connection and try again. You were not charged.", "ai_unreachable");
  }
  if (err instanceof Anthropic.RateLimitError) {
    const retryAfter = err.headers?.get?.("retry-after") ?? undefined;
    return new HttpError(
      429,
      "The AI service is rate-limited right now. Please wait a moment and retry. You were not charged.",
      "ai_rate_limited",
      retryAfter ? { "Retry-After": retryAfter } : undefined,
    );
  }
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    console.error("Anthropic auth error", err.message);
    return new HttpError(503, "The AI service is misconfigured on the server (invalid API key). You were not charged.", "ai_auth");
  }
  if (err instanceof Anthropic.BadRequestError) {
    console.error("Anthropic bad request", err.message);
    return new HttpError(400, "Claude could not process this input (for example, an unsupported or corrupt image). You were not charged.", "ai_bad_request");
  }
  if (err instanceof Anthropic.InternalServerError || (err instanceof Anthropic.APIError && (err.status ?? 0) >= 500)) {
    return new HttpError(503, "The AI service is temporarily unavailable or overloaded. Please retry shortly. You were not charged.", "ai_unavailable");
  }
  if (err instanceof Anthropic.APIError) {
    console.error("Anthropic API error", err.status, err.message);
    return new HttpError(502, "The AI request failed. Please try again. You were not charged.", "ai_error");
  }
  console.error("Unexpected AI error", err);
  return new HttpError(500, "Unexpected error while contacting the AI service. You were not charged.", "ai_error");
}
