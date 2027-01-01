import { ACTION_COSTS, type AiAction } from "@/config/billing";
import type { BillingStore } from "./store";

export class InsufficientCreditsError extends Error {
  constructor(public readonly required: number) {
    super(`This action needs ${required} credit${required === 1 ? "" : "s"}. Buy more credits to continue.`);
  }
}

export class DuplicateRequestError extends Error {
  constructor() {
    super("This request was already submitted. Refresh or start a new request.");
  }
}

/**
 * Run an AI action with server-side credit accounting:
 *  1. Hold the action's cost (fails fast if the balance is too low, and
 *     rejects a re-used request id so double submissions are never charged twice).
 *  2. Run the action.
 *  3. On success keep the charge; on any failure refund it in full.
 * `settled` is false only when the charge couldn't be recorded after a successful call.
 */
export async function runChargedAction<T>(opts: {
  store: BillingStore;
  userId: string;
  requestId: string;
  action: AiAction;
  run: () => Promise<T>;
}): Promise<{ result: T; charged: number; settled: boolean }> {
  const { store, userId, requestId, action, run } = opts;
  const cost = ACTION_COSTS[action];

  const reserved = await store.reserveCredits(userId, requestId, action, cost);
  if (reserved === "insufficient") throw new InsufficientCreditsError(cost);
  if (reserved === "duplicate") throw new DuplicateRequestError();

  let result: T;
  try {
    result = await run();
  } catch (err) {
    await store.settleUsage(userId, requestId, false).catch((settleErr) => {
      // The stale-hold sweep in reserve_credits refunds it later if this fails.
      console.error("Failed to refund credit hold", settleErr);
    });
    throw err;
  }
  // The model already answered: a failure to record the charge must not cost the user the
  // result. Retry briefly; if it still fails, return the result anyway. The hold stays pending
  // and the stale-hold sweep in reserve_credits refunds it on the user's next reservation once
  // it is 15 minutes old (the user is never over-charged, at worst this one action is free).
  const settled = await settleWithRetry(store, userId, requestId);
  return { result, charged: cost, settled };
}

/** Delays between settle attempts after a successful call (ms). Exported for tests. */
export const SETTLE_RETRY_DELAYS_MS = [200, 1000];

async function settleWithRetry(store: BillingStore, userId: string, requestId: string): Promise<boolean> {
  for (let attempt = 0; ; attempt++) {
    try {
      await store.settleUsage(userId, requestId, true);
      return true;
    } catch (err) {
      if (attempt >= SETTLE_RETRY_DELAYS_MS.length) {
        console.error(`Failed to settle credit hold for request ${requestId}; the user's next reservation will refund it once it is 15 minutes old`, err);
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, SETTLE_RETRY_DELAYS_MS[attempt]));
    }
  }
}
