"use client";

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export function newRequestId(): string {
  return crypto.randomUUID();
}

export async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(0, "Network error. Check your connection and try again.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, json?.error?.message ?? `Request failed (${res.status}).`, json?.error?.code);
  }
  return json as T;
}

export type AiResponse<T> = {
  data: T;
  meta: { model: string; charged: number; balance: number; inputTokens: number; outputTokens: number };
};

/** Tell the header's credit badge to refresh. */
export function notifyCreditsChanged(balance?: number) {
  window.dispatchEvent(new CustomEvent("credits-changed", { detail: balance }));
}
