/**
 * Central billing configuration — the single source of truth for credit packs,
 * prices and per-action costs. Both the UI and the server import from here.
 *
 * ⚠️ TEST / DEMO CONFIGURATION. These packs and INR prices are samples for
 * Razorpay test mode. They are NOT final production pricing.
 */

export const PRICING_IS_DEMO = true;

export const CURRENCY = "INR" as const;

/** Credits granted once when a new account is created. */
export const FREE_TIER_CREDITS = 10;

export type CreditPack = {
  id: string;
  name: string;
  credits: number;
  /** Price in paise (1 INR = 100 paise), as Razorpay expects. */
  pricePaise: number;
  description: string;
};

export const CREDIT_PACKS: readonly CreditPack[] = [
  {
    id: "starter",
    name: "Starter (demo)",
    credits: 50,
    pricePaise: 9900,
    description: "Enough for a couple of dozen solved problems.",
  },
  {
    id: "standard",
    name: "Standard (demo)",
    credits: 150,
    pricePaise: 24900,
    description: "For regular task authoring and review.",
  },
  {
    id: "pro",
    name: "Pro (demo)",
    credits: 500,
    pricePaise: 69900,
    description: "For heavy evaluation-task pipelines.",
  },
] as const;

export type AiAction = "analyze_image" | "solve" | "eval_task" | "review_responses";

/** Credits charged per successful AI action. Failed requests are never charged. */
export const ACTION_COSTS: Record<AiAction, number> = {
  analyze_image: 1,
  solve: 2,
  eval_task: 3,
  review_responses: 2,
};

export const ACTION_LABELS: Record<AiAction, string> = {
  analyze_image: "Image analysis",
  solve: "Step-by-step solution",
  eval_task: "Evaluation task draft",
  review_responses: "Model response review",
};

export function getPack(id: string): CreditPack | undefined {
  return CREDIT_PACKS.find((p) => p.id === id);
}

export function formatInr(paise: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: CURRENCY }).format(paise / 100);
}
