import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { SupabaseBillingStore, type BillingStore } from "./store";

let store: BillingStore | null = null;

export function getBillingStore(): BillingStore {
  store ??= new SupabaseBillingStore(createAdminClient());
  return store;
}
