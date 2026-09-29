import { isAnthropicConfigured, isRazorpayConfigured, isSupabaseConfigured } from "@/lib/env";

/** Reports which integrations are configured (booleans only, never values). */
export async function GET() {
  return Response.json({
    supabase: isSupabaseConfigured(),
    anthropic: isAnthropicConfigured(),
    razorpayTestMode: isRazorpayConfigured(),
    razorpayWebhook: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
  });
}
