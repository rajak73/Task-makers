import { describe, expect, test } from "vitest";
import { ImageValidationError, MAX_IMAGE_BYTES, validateImage } from "@/lib/validation/image";
import { EvalTaskRequest, ReviewResponsesRequest, SolveRequest, VerifyPaymentRequest } from "@/lib/validation/requests";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const b64 = (b: Buffer) => b.toString("base64");

describe("validateImage", () => {
  test("accepts a PNG whose bytes match the declared type", () => {
    const out = validateImage({ mediaType: "image/png", data: b64(PNG) });
    expect(out.mediaType).toBe("image/png");
    expect(out.bytes).toBe(PNG.length);
  });
  test("strips a data URL prefix", () => {
    expect(validateImage({ mediaType: "image/jpeg", data: `data:image/jpeg;base64,${b64(JPEG)}` }).mediaType).toBe("image/jpeg");
  });
  test("rejects unsupported declared types", () => {
    expect(() => validateImage({ mediaType: "image/svg+xml", data: b64(PNG) })).toThrow(ImageValidationError);
    expect(() => validateImage({ mediaType: "application/pdf", data: b64(PNG) })).toThrow(/Unsupported/);
  });
  test("rejects content that does not match the declared type", () => {
    expect(() => validateImage({ mediaType: "image/png", data: b64(JPEG) })).toThrow(/does not match/);
  });
  test("rejects non-image bytes and invalid base64", () => {
    expect(() => validateImage({ mediaType: "image/png", data: b64(Buffer.from("<script>alert(1)</script>")) })).toThrow(/not a recognised image/);
    expect(() => validateImage({ mediaType: "image/png", data: "@@@not base64@@@" })).toThrow(/base64/);
    expect(() => validateImage({ mediaType: "image/png", data: "" })).toThrow(ImageValidationError);
  });
  test("rejects images over 5 MB", () => {
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_IMAGE_BYTES)]);
    expect(() => validateImage({ mediaType: "image/png", data: b64(big) })).toThrow(/larger than 5 MB/);
  });
});

describe("request schemas", () => {
  const requestId = "abcDEF12-3456";

  test("solve needs text or an image and a valid request id", () => {
    expect(SolveRequest.safeParse({ requestId, problem: "", subject: "physics" }).success).toBe(false);
    expect(SolveRequest.safeParse({ requestId, problem: "Find v.", subject: "physics" }).success).toBe(true);
    expect(SolveRequest.safeParse({ requestId: "bad id!", problem: "Find v.", subject: "physics" }).success).toBe(false);
    expect(SolveRequest.safeParse({ requestId, problem: "Find v.", subject: "chemistry" }).success).toBe(false);
  });
  test("problem text length is bounded", () => {
    expect(SolveRequest.safeParse({ requestId, problem: "x".repeat(8_001), subject: "physics" }).success).toBe(false);
  });
  test("eval task requires a draft prompt", () => {
    expect(EvalTaskRequest.safeParse({ requestId, draftPrompt: "  ", subject: "mathematics" }).success).toBe(false);
    const ok = EvalTaskRequest.safeParse({ requestId, draftPrompt: "Integrate x^2", subject: "mathematics" });
    expect(ok.success && ok.data.topic).toBe("");
  });
  test("response review requires 1-5 non-empty responses and a reference answer", () => {
    const base = { requestId, taskPrompt: "Q", referenceAnswer: "42" };
    expect(ReviewResponsesRequest.safeParse({ ...base, responses: [] }).success).toBe(false);
    expect(ReviewResponsesRequest.safeParse({ ...base, responses: [" "] }).success).toBe(false);
    expect(ReviewResponsesRequest.safeParse({ ...base, responses: Array(6).fill("r") }).success).toBe(false);
    expect(ReviewResponsesRequest.safeParse({ ...base, referenceAnswer: "", responses: ["r"] }).success).toBe(false);
    expect(ReviewResponsesRequest.safeParse({ ...base, responses: ["r"] }).success).toBe(true);
  });
  test("payment verification ignores client-supplied amounts or credits", () => {
    const parsed = VerifyPaymentRequest.parse({
      razorpay_order_id: "order_1",
      razorpay_payment_id: "pay_1",
      razorpay_signature: "sig",
      amount: 1,
      credits: 99999,
    });
    expect(parsed).not.toHaveProperty("amount");
    expect(parsed).not.toHaveProperty("credits");
  });
});
