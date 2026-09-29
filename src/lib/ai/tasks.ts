import "server-only";
import type { z } from "zod";
import { callClaude } from "./claude";
import { ANALYZE_IMAGE_SYSTEM, EVAL_TASK_SYSTEM, REVIEW_RESPONSES_SYSTEM, SOLVE_SYSTEM } from "./prompts";
import { EvalTaskSchema, ImageAnalysisSchema, ResponseReviewSchema, SolutionSchema } from "./schemas";
import type { AnalyzeImageRequest, EvalTaskRequest, ReviewResponsesRequest, SolveRequest } from "@/lib/validation/requests";
import type { ValidImage } from "@/lib/validation/image";

/** Escape angle brackets so user text cannot close our delimiting tags. */
function fence(tag: string, body: string, attrs = ""): string {
  const safe = body.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<${tag}${attrs ? ` ${attrs}` : ""}>\n${safe}\n</${tag}>`;
}

const imageNote = (image: ValidImage | null) =>
  image ? "An image is attached above." : "No image is attached.";

export function analyzeImage(input: z.infer<typeof AnalyzeImageRequest>, image: ValidImage) {
  const text = [
    `Subject: ${input.subject}.`,
    imageNote(image),
    input.problem ? fence("problem", input.problem) : "No problem text was provided; describe the image only.",
  ].join("\n\n");
  return callClaude({ system: ANALYZE_IMAGE_SYSTEM, text, image, schema: ImageAnalysisSchema });
}

export function solveProblem(input: z.infer<typeof SolveRequest>, image: ValidImage | null) {
  const parts = [`Subject: ${input.subject}.`, imageNote(image), fence("problem", input.problem || "(no text — the problem is in the image)")];
  if (input.observations?.length) {
    const lines = input.observations.map(
      (o) => `- [${o.kind}] ${o.description}${o.value ? ` | value: ${o.value}` : ""}${o.unit ? ` | unit: ${o.unit}` : ""}`,
    );
    parts.push(fence("observations", `User-reviewed image observations:\n${lines.join("\n")}`));
  }
  if (input.confirmedAssumptions?.length) {
    parts.push(fence("observations", `Assumptions the user has confirmed:\n${input.confirmedAssumptions.map((a) => `- ${a}`).join("\n")}`));
  }
  return callClaude({ system: SOLVE_SYSTEM, text: parts.join("\n\n"), image, schema: SolutionSchema });
}

export function buildEvalTask(input: z.infer<typeof EvalTaskRequest>, image: ValidImage | null) {
  const text = [
    `Subject: ${input.subject}.`,
    input.topic ? `Topic given by the user: ${input.topic}.` : "No topic given.",
    `Requested answer format: ${input.answerFormat || "not specified — choose a clear, checkable format and state it"}.`,
    imageNote(image),
    fence("draft_prompt", input.draftPrompt),
    input.instructions ? fence("instructions", input.instructions) : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return callClaude({ system: EVAL_TASK_SYSTEM, text, image, schema: EvalTaskSchema });
}

export function reviewResponses(input: z.infer<typeof ReviewResponsesRequest>, image: ValidImage | null) {
  const text = [
    imageNote(image),
    fence("problem", input.taskPrompt),
    fence("problem", `Reference solution:\n${input.referenceSolution || "(not provided)"}`, 'kind="reference_solution"'),
    fence("problem", `Reference final answer: ${input.referenceAnswer}`, 'kind="reference_answer"'),
    ...input.responses.map((r, i) => fence("model_response", r, `index="${i + 1}"`)),
  ].join("\n\n");
  return callClaude({ system: REVIEW_RESPONSES_SYSTEM, text, image, schema: ResponseReviewSchema });
}
