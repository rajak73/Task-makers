import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { SupabaseBillingStore, type BillingStore, type RpcClient } from "./store";

let store: BillingStore | null = null;

export function getBillingStore(): BillingStore {
  // Cast: checking the full generic Supabase client against RpcClient is too deep for tsc.
  store ??= new SupabaseBillingStore(createAdminClient() as unknown as RpcClient);
  return store;
}
