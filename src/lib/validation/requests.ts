import { z } from "zod";
import { ObservationSchema } from "@/lib/ai/schemas";

/** Input limits for AI endpoints (characters). */
export const LIMITS = {
  problem: 8_000,
  instructions: 4_000,
  field: 200,
  modelResponse: 20_000,
  maxResponses: 5,
  maxObservations: 100,
} as const;

const RequestId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,64}$/, "Invalid request id.");

const ImagePayload = z
  .object({
    mediaType: z.string().max(40),
    // ~5 MB decoded => ~6.7 MB base64; exact size check happens in validateImage.
    data: z.string().max(7_200_000),
  })
  .nullable()
  .optional();

const Subject = z.enum(["physics", "mathematics"]);

export const AnalyzeImageRequest = z.object({
  requestId: RequestId,
  problem: z.string().max(LIMITS.problem).default(""),
  subject: Subject,
  image: ImagePayload.refine((v) => v != null, "An image is required for image analysis."),
});

export const SolveRequest = z
  .object({
    requestId: RequestId,
    problem: z.string().trim().max(LIMITS.problem),
    subject: Subject,
    image: ImagePayload,
    observations: z.array(ObservationSchema).max(LIMITS.maxObservations).optional(),
    confirmedAssumptions: z.array(z.string().max(1_000)).max(50).optional(),
  })
  .refine((v) => v.problem.length > 0 || v.image, { message: "Enter a problem or attach an image." });

export const EvalTaskRequest = z
  .object({
    requestId: RequestId,
    draftPrompt: z.string().trim().max(LIMITS.problem),
    subject: Subject,
    topic: z.string().trim().max(LIMITS.field).default(""),
    answerFormat: z.string().trim().max(LIMITS.field).default(""),
    instructions: z.string().trim().max(LIMITS.instructions).default(""),
    image: ImagePayload,
  })
  .refine((v) => v.draftPrompt.length > 0, { message: "Enter a draft prompt.", path: ["draftPrompt"] });

export const ReviewResponsesRequest = z.object({
  requestId: RequestId,
  taskPrompt: z.string().trim().min(1, "The task prompt is required.").max(LIMITS.problem),
  referenceSolution: z.string().trim().max(LIMITS.problem * 2).default(""),
  referenceAnswer: z.string().trim().min(1, "A reference final answer is required.").max(2_000),
  image: ImagePayload,
  responses: z
    .array(z.string().trim().min(1, "Model responses cannot be empty.").max(LIMITS.modelResponse))
    .min(1, "Paste at least one model response.")
    .max(LIMITS.maxResponses),
});

export const CreateOrderRequest = z.object({ packId: z.string().max(40) });

export const VerifyPaymentRequest = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(200),
});

export const PaymentStatusRequest = z.object({
  orderId: z.string().min(1).max(100),
  status: z.enum(["failed", "cancelled"]),
  reason: z.string().max(500).optional(),
});

export function formatZodError(err: z.ZodError): string {
  return err.issues.map((i) => i.message).join(" ");
}
