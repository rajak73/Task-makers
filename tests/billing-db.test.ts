import { beforeEach, describe, expect, test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { SqlBillingStore } from "@/lib/billing/store";
import { asUser, createTestDb, createUser } from "./db";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";

let db: PGlite;
let store: SqlBillingStore;

async function balance(userId: string) {
  const r = await db.query<{ credits: number }>("select credits from public.profiles where id = $1", [userId]);
  return r.rows[0]?.credits;
}

beforeEach(async () => {
  ({ db, store } = await createTestDb());
  await createUser(db, A);
  await createUser(db, B);
});

describe("profiles & free tier", () => {
  test("free credits are granted exactly once", async () => {
    await store.ensureProfile(A, "a@example.com", 10);
    await store.ensureProfile(A, "a@example.com", 10);
    expect(await balance(A)).toBe(10);
  });
});

describe("credit accounting", () => {
  beforeEach(async () => {
    await store.ensureProfile(A, "a@example.com", 5);
  });

  test("successful action keeps the charge", async () => {
    expect(await store.reserveCredits(A, "req-00001", "solve", 2)).toBe("reserved");
    expect(await balance(A)).toBe(3);
    expect(await store.settleUsage(A, "req-00001", true)).toBe("completed");
    expect(await balance(A)).toBe(3);
  });

  test("failed action is fully refunded", async () => {
    await store.reserveCredits(A, "req-00002", "solve", 2);
    expect(await store.settleUsage(A, "req-00002", false)).toBe("refunded");
    expect(await balance(A)).toBe(5);
  });

  test("settling twice has no further effect", async () => {
    await store.reserveCredits(A, "req-00003", "solve", 2);
    await store.settleUsage(A, "req-00003", false);
    expect(await store.settleUsage(A, "req-00003", false)).toBe("already_settled");
    expect(await store.settleUsage(A, "req-00003", true)).toBe("already_settled");
    expect(await balance(A)).toBe(5);
  });

  test("a duplicate submission (same request id) is never charged twice", async () => {
    expect(await store.reserveCredits(A, "req-dup-01", "solve", 2)).toBe("reserved");
    expect(await store.reserveCredits(A, "req-dup-01", "solve", 2)).toBe("duplicate");
    await store.settleUsage(A, "req-dup-01", true);
    expect(await store.reserveCredits(A, "req-dup-01", "solve", 2)).toBe("duplicate");
    expect(await balance(A)).toBe(3);
  });

  test("request ids are per user: another user's id never blocks yours", async () => {
    await store.ensureProfile(B, "b@example.com", 5);
    expect(await store.reserveCredits(A, "req-shared-01", "solve", 2)).toBe("reserved");
    expect(await store.reserveCredits(B, "req-shared-01", "solve", 2)).toBe("reserved");
    expect(await store.settleUsage(B, "req-shared-01", false)).toBe("refunded");
    expect(await balance(A)).toBe(3);
    expect(await balance(B)).toBe(5);
    expect(await store.reserveCredits(A, "req-shared-01", "solve", 2)).toBe("duplicate");
  });

  test("the balance can be read without touching the profile", async () => {
    await store.reserveCredits(A, "req-bal-01", "solve", 2);
    expect(await store.getCredits(A)).toBe(3);
    expect(await store.getCredits(B)).toBeNull();
  });

  test("insufficient balance is rejected without charging", async () => {
    expect(await store.reserveCredits(A, "req-big-01", "eval_task", 6)).toBe("insufficient");
    expect(await balance(A)).toBe(5);
  });

  test("a user cannot settle another user's request", async () => {
    await store.ensureProfile(B, "b@example.com", 5);
    await store.reserveCredits(A, "req-00004", "solve", 2);
    expect(await store.settleUsage(B, "req-00004", false)).toBe("not_found");
    expect(await balance(A)).toBe(3);
  });

  test("stale holds are refunded on the next reservation", async () => {
    await store.reserveCredits(A, "req-stale1", "solve", 2);
    await db.query("update public.usage_events set created_at = now() - interval '1 hour' where request_id = 'req-stale1'");
    await store.reserveCredits(A, "req-fresh1", "solve", 2);
    const r = await db.query<{ status: string }>("select status from public.usage_events where request_id = 'req-stale1'");
    expect(r.rows[0].status).toBe("refunded");
    expect(await balance(A)).toBe(3);
  });

  test("ledger sums to the balance", async () => {
    await store.reserveCredits(A, "req-l1-001", "solve", 2);
    await store.settleUsage(A, "req-l1-001", true);
    await store.reserveCredits(A, "req-l2-001", "solve", 2);
    await store.settleUsage(A, "req-l2-001", false);
    const r = await db.query<{ total: number }>("select sum(delta)::int as total from public.credit_ledger where user_id = $1", [A]);
    expect(r.rows[0].total).toBe(await balance(A));
  });
});

describe("payments", () => {
  beforeEach(async () => {
    await store.ensureProfile(A, "a@example.com", 0);
    await store.ensureProfile(B, "b@example.com", 0);
    await store.createPayment({ userId: A, packId: "starter", credits: 50, amountPaise: 9900, currency: "INR", orderId: "order_A1" });
  });

  test("granting a payment twice only adds credits once", async () => {
    expect(await store.grantPayment("order_A1", "pay_1", A)).toBe("granted");
    expect(await store.grantPayment("order_A1", "pay_1", A)).toBe("already_paid");
    expect(await store.grantPayment("order_A1", "pay_1", null, 9900)).toBe("already_paid");
    expect(await balance(A)).toBe(50);
  });

  test("another user cannot claim someone else's order", async () => {
    expect(await store.grantPayment("order_A1", "pay_1", B)).toBe("user_mismatch");
    expect(await balance(A)).toBe(0);
    expect(await balance(B)).toBe(0);
  });

  test("amount mismatch is rejected", async () => {
    expect(await store.grantPayment("order_A1", "pay_1", null, 100)).toBe("amount_mismatch");
    expect(await balance(A)).toBe(0);
  });

  test("unknown order", async () => {
    expect(await store.grantPayment("order_nope", "pay_1")).toBe("not_found");
  });

  test("cancelled or failed orders can still be paid later, but paid is never downgraded", async () => {
    expect(await store.markPaymentStatus("order_A1", "cancelled", null, A)).toBe("updated");
    expect(await store.grantPayment("order_A1", "pay_1")).toBe("granted");
    expect(await store.markPaymentStatus("order_A1", "failed", "late failure")).toBe("already_paid");
    const r = await db.query<{ status: string }>("select status from public.payments where razorpay_order_id = 'order_A1'");
    expect(r.rows[0].status).toBe("paid");
  });

  test("a user cannot cancel another user's order", async () => {
    expect(await store.markPaymentStatus("order_A1", "cancelled", null, B)).toBe("user_mismatch");
  });
});

describe("row level security", () => {
  beforeEach(async () => {
    await store.ensureProfile(A, "a@example.com", 10);
    await store.ensureProfile(B, "b@example.com", 10);
    await store.createPayment({ userId: B, packId: "starter", credits: 50, amountPaise: 9900, currency: "INR", orderId: "order_B1" });
  });

  test("users only see their own profile and payments", async () => {
    await asUser(db, A, async () => {
      const profiles = await db.query<{ id: string }>("select id from public.profiles");
      expect(profiles.rows.map((r) => r.id)).toEqual([A]);
      const payments = await db.query("select * from public.payments");
      expect(payments.rows).toHaveLength(0);
    });
  });

  test("users cannot modify their balance directly", async () => {
    await asUser(db, A, async () => {
      await expect(db.query("update public.profiles set credits = 9999 where id = $1", [A])).rejects.toThrow(/permission denied/);
      await expect(
        db.query("insert into public.credit_ledger (user_id, delta, reason, idempotency_key) values ($1, 100, 'purchase', 'x')", [A]),
      ).rejects.toThrow(/permission denied/);
    });
    expect(await balance(A)).toBe(10);
  });

  test("users cannot call the billing functions", async () => {
    await asUser(db, A, async () => {
      await expect(db.query("select public.grant_payment('order_B1', 'pay_x')")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.ensure_profile($1, 'a', 1000)", [A])).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.webhook_events")).rejects.toThrow(/permission denied/);
    });
  });
});
