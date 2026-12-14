/**
 * Billing persistence. All balance-changing logic lives in SQL functions
 * (supabase/migrations/0001_init.sql) so it is atomic and enforced by the
 * database; this interface is the thin typed wrapper the server uses.
 */

export type ReserveResult = "reserved" | "duplicate" | "insufficient";
export type SettleResult = "completed" | "refunded" | "already_settled" | "not_found";
export type GrantResult = "granted" | "already_paid" | "not_found" | "amount_mismatch" | "user_mismatch";
export type MarkResult = "updated" | "already_paid" | "not_found" | "user_mismatch";

export type ProfileRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  credits: number;
  created_at: string;
};

export type NewPayment = {
  userId: string;
  packId: string;
  credits: number;
  amountPaise: number;
  currency: string;
  orderId: string;
};

export interface BillingStore {
  ensureProfile(userId: string, email: string | null, freeCredits: number): Promise<ProfileRow>;
  /** Current balance, read-only (null if there is no profile). */
  getCredits(userId: string): Promise<number | null>;
  reserveCredits(userId: string, requestId: string, action: string, cost: number): Promise<ReserveResult>;
  settleUsage(userId: string, requestId: string, success: boolean): Promise<SettleResult>;
  createPayment(p: NewPayment): Promise<void>;
  grantPayment(orderId: string, paymentId: string, expectedUser?: string | null, amountPaise?: number | null): Promise<GrantResult>;
  markPaymentStatus(orderId: string, status: "failed" | "cancelled", reason?: string | null, expectedUser?: string | null): Promise<MarkResult>;
  recordWebhookEvent(eventId: string, eventType: string): Promise<boolean>;
}

type QueryResult = PromiseLike<{ data: unknown; error: { message: string } | null }>;
/** The parts of the Supabase client the store uses. */
export type RpcClient = {
  rpc(fn: string, args: Record<string, unknown>): QueryResult;
  from(table: "profiles"): { select(columns: "credits"): { eq(column: "id", value: string): { maybeSingle(): QueryResult } } };
};

/** Implementation over Supabase (service-role client). */
export class SupabaseBillingStore implements BillingStore {
  constructor(private readonly client: RpcClient) {}

  private async call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client.rpc(fn, args);
    if (error) throw new Error(`${fn} failed: ${error.message}`);
    return data as T;
  }

  ensureProfile(userId: string, email: string | null, freeCredits: number) {
    return this.call<ProfileRow>("ensure_profile", { p_user_id: userId, p_email: email, p_free_credits: freeCredits });
  }
  async getCredits(userId: string) {
    const { data, error } = await this.client.from("profiles").select("credits").eq("id", userId).maybeSingle();
    if (error) throw new Error(`profiles read failed: ${error.message}`);
    return (data as { credits: number } | null)?.credits ?? null;
  }
  reserveCredits(userId: string, requestId: string, action: string, cost: number) {
    return this.call<ReserveResult>("reserve_credits", { p_user_id: userId, p_request_id: requestId, p_action: action, p_cost: cost });
  }
  settleUsage(userId: string, requestId: string, success: boolean) {
    return this.call<SettleResult>("settle_usage", { p_user_id: userId, p_request_id: requestId, p_success: success });
  }
  async createPayment(p: NewPayment) {
    await this.call("create_payment", {
      p_user_id: p.userId,
      p_pack_id: p.packId,
      p_credits: p.credits,
      p_amount_paise: p.amountPaise,
      p_currency: p.currency,
      p_order_id: p.orderId,
    });
  }
  grantPayment(orderId: string, paymentId: string, expectedUser: string | null = null, amountPaise: number | null = null) {
    return this.call<GrantResult>("grant_payment", {
      p_order_id: orderId,
      p_payment_id: paymentId,
      p_expected_user: expectedUser,
      p_amount_paise: amountPaise,
    });
  }
  markPaymentStatus(orderId: string, status: "failed" | "cancelled", reason: string | null = null, expectedUser: string | null = null) {
    return this.call<MarkResult>("mark_payment_status", {
      p_order_id: orderId,
      p_status: status,
      p_reason: reason,
      p_expected_user: expectedUser,
    });
  }
  recordWebhookEvent(eventId: string, eventType: string) {
    return this.call<boolean>("record_webhook_event", { p_event_id: eventId, p_event_type: eventType });
  }
}

/** Minimal SQL executor (e.g. node-postgres or PGlite). Used in tests. */
export type SqlQuery = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

/** Implementation that calls the same SQL functions directly. */
export class SqlBillingStore implements BillingStore {
  constructor(private readonly query: SqlQuery) {}

  private async scalar<T>(sql: string, params: unknown[]): Promise<T> {
    const { rows } = await this.query(sql, params);
    return Object.values(rows[0] ?? {})[0] as T;
  }

  async ensureProfile(userId: string, email: string | null, freeCredits: number) {
    const { rows } = await this.query("select * from public.ensure_profile($1, $2, $3)", [userId, email, freeCredits]);
    return rows[0] as unknown as ProfileRow;
  }
  async getCredits(userId: string) {
    const { rows } = await this.query("select credits from public.profiles where id = $1", [userId]);
    return rows[0] ? Number(rows[0].credits) : null;
  }
  reserveCredits(userId: string, requestId: string, action: string, cost: number) {
    return this.scalar<ReserveResult>("select public.reserve_credits($1, $2, $3, $4)", [userId, requestId, action, cost]);
  }
  settleUsage(userId: string, requestId: string, success: boolean) {
    return this.scalar<SettleResult>("select public.settle_usage($1, $2, $3)", [userId, requestId, success]);
  }
  async createPayment(p: NewPayment) {
    await this.query("select public.create_payment($1, $2, $3, $4, $5, $6)", [
      p.userId, p.packId, p.credits, p.amountPaise, p.currency, p.orderId,
    ]);
  }
  grantPayment(orderId: string, paymentId: string, expectedUser: string | null = null, amountPaise: number | null = null) {
    return this.scalar<GrantResult>("select public.grant_payment($1, $2, $3::uuid, $4::int)", [orderId, paymentId, expectedUser, amountPaise]);
  }
  markPaymentStatus(orderId: string, status: "failed" | "cancelled", reason: string | null = null, expectedUser: string | null = null) {
    return this.scalar<MarkResult>("select public.mark_payment_status($1, $2, $3, $4::uuid)", [orderId, status, reason, expectedUser]);
  }
  recordWebhookEvent(eventId: string, eventType: string) {
    return this.scalar<boolean>("select public.record_webhook_event($1, $2)", [eventId, eventType]);
  }
}
