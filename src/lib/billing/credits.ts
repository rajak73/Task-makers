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
 */
export async function runChargedAction<T>(opts: {
  store: BillingStore;
  userId: string;
  requestId: string;
  action: AiAction;
  run: () => Promise<T>;
}): Promise<{ result: T; charged: number }> {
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
  await store.settleUsage(userId, requestId, true);
  return { result, charged: cost };
}
