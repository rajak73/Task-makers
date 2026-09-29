import { describe, expect, test } from "vitest";
import { signPayload, verifyCheckoutSignature, verifyWebhookSignature } from "@/lib/billing/razorpay-signature";

const SECRET = "test_secret_value";

describe("checkout signature", () => {
  const good = signPayload(SECRET, "order_1|pay_1");

  test("accepts a valid signature", () => {
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: good, keySecret: SECRET })).toBe(true);
  });
  test("rejects a signature for a different payment or order", () => {
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_2", signature: good, keySecret: SECRET })).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "order_2", paymentId: "pay_1", signature: good, keySecret: SECRET })).toBe(false);
  });
  test("rejects the wrong secret, malformed and empty signatures", () => {
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: good, keySecret: "other" })).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: "zz-not-hex", keySecret: SECRET })).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: good.slice(0, 10), keySecret: SECRET })).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: "", keySecret: SECRET })).toBe(false);
  });
});

describe("webhook signature", () => {
  const body = '{"event":"payment.captured","payload":{}}';
  test("verifies over the raw body", () => {
    expect(verifyWebhookSignature({ rawBody: body, signature: signPayload(SECRET, body), webhookSecret: SECRET })).toBe(true);
  });
  test("re-serialized JSON does not verify", () => {
    const reserialized = JSON.stringify(JSON.parse(body), null, 2);
    expect(verifyWebhookSignature({ rawBody: reserialized, signature: signPayload(SECRET, body), webhookSecret: SECRET })).toBe(false);
  });
  test("missing signature or secret fails closed", () => {
    expect(verifyWebhookSignature({ rawBody: body, signature: null, webhookSecret: SECRET })).toBe(false);
    expect(verifyWebhookSignature({ rawBody: body, signature: signPayload("", body), webhookSecret: "" })).toBe(false);
  });
});
