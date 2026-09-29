import { beforeEach, describe, expect, test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { signPayload } from "@/lib/billing/razorpay-signature";
import type { SqlBillingStore } from "@/lib/billing/store";
import { processRazorpayWebhook } from "@/lib/billing/webhook";
import { createTestDb, createUser } from "./db";

const SECRET = "whsec_test";
const USER = "00000000-0000-4000-8000-0000000000c1";
let db: PGlite;
let store: SqlBillingStore;

function event(type: string, payment: Record<string, unknown>) {
  return JSON.stringify({ event: type, payload: { payment: { entity: payment } } });
}

function deliver(rawBody: string, eventId: string | null = "evt_1", signature = signPayload(SECRET, rawBody)) {
  return processRazorpayWebhook({ rawBody, signature, eventId, secret: SECRET, store });
}

async function balance() {
  return (await db.query<{ credits: number }>("select credits from public.profiles where id = $1", [USER])).rows[0].credits;
}

beforeEach(async () => {
  ({ db, store } = await createTestDb());
  await createUser(db, USER);
  await store.ensureProfile(USER, "c@example.com", 0);
  await store.createPayment({ userId: USER, packId: "starter", credits: 50, amountPaise: 9900, currency: "INR", orderId: "order_W1" });
});

describe("razorpay webhook", () => {
  const captured = event("payment.captured", { id: "pay_W1", order_id: "order_W1", amount: 9900, status: "captured" });

  test("rejects an invalid signature without side effects", async () => {
    const out = await deliver(captured, "evt_1", "deadbeef");
    expect(out.status).toBe(400);
    expect(await balance()).toBe(0);
  });

  test("grants credits for a captured payment", async () => {
    const out = await deliver(captured);
    expect(out).toEqual({ status: 200, body: { ok: true, result: "granted" } });
    expect(await balance()).toBe(50);
  });

  test("retried delivery of the same event is idempotent", async () => {
    await deliver(captured, "evt_1");
    const retry = await deliver(captured, "evt_1");
    expect(retry.body.result).toBe("duplicate_event");
    expect(await balance()).toBe(50);
  });

  test("payment.captured + order.paid for the same order grant once", async () => {
    await deliver(captured, "evt_1");
    const orderPaid = JSON.stringify({
      event: "order.paid",
      payload: {
        payment: { entity: { id: "pay_W1", order_id: "order_W1", amount: 9900, status: "captured" } },
        order: { entity: { id: "order_W1", amount_paid: 9900 } },
      },
    });
    const out = await deliver(orderPaid, "evt_2");
    expect(out.body.result).toBe("already_paid");
    expect(await balance()).toBe(50);
  });

  test("webhook after checkout verification does not double-grant", async () => {
    expect(await store.grantPayment("order_W1", "pay_W1", USER)).toBe("granted");
    await deliver(captured, "evt_3");
    expect(await balance()).toBe(50);
  });

  test("amount mismatch does not grant", async () => {
    const tampered = event("payment.captured", { id: "pay_W1", order_id: "order_W1", amount: 100, status: "captured" });
    const out = await deliver(tampered, "evt_4");
    expect(out.body.result).toBe("amount_mismatch");
    expect(await balance()).toBe(0);
  });

  test("payment.failed marks the order failed", async () => {
    const failed = event("payment.failed", { id: "pay_F", order_id: "order_W1", amount: 9900, status: "failed", error_description: "Card declined" });
    await deliver(failed, "evt_5");
    const r = await db.query<{ status: string; failure_reason: string }>("select status, failure_reason from public.payments where razorpay_order_id = 'order_W1'");
    expect(r.rows[0]).toEqual({ status: "failed", failure_reason: "Card declined" });
  });

  test("works without an event id header (falls back to body hash)", async () => {
    await deliver(captured, null);
    const again = await deliver(captured, null);
    expect(again.body.result).toBe("duplicate_event");
    expect(await balance()).toBe(50);
  });

  test("unknown events are acknowledged and ignored", async () => {
    const out = await deliver(JSON.stringify({ event: "refund.created", payload: {} }), "evt_6");
    expect(out).toEqual({ status: 200, body: { ok: true, result: "ignored_event" } });
  });
});
