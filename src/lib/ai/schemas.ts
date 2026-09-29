import { z } from "zod";

/**
 * Structured-output schemas for every Claude call. These are sent to the API
 * as JSON schema (output_config.format) and the response is validated against
 * them again on the server. Types are shared with the UI.
 */

const Step = z.object({
  explanation: z.string().describe("Reasoning for this step in plain language. May contain inline LaTeX in $...$."),
  math: z.string().describe("Equation(s) or substitution for this step as LaTeX without surrounding $ delimiters. Empty string if none."),
});

const CheckStatus = z.enum(["pass", "concern", "not_checked"]);
const Check = z.object({ status: CheckStatus, notes: z.string() });

export const AiReviewSchema = z.object({
  arithmetic: Check,
  units: Check,
  signs: Check,
  assumptions: Check,
  answer_follows_from_given: Check,
  summary: z.string(),
});

// ---------------------------------------------------------------------------

export const ObservationSchema = z.object({
  id: z.string(),
  kind: z.enum(["label", "value", "unit", "axis", "arrow", "relationship", "diagram_element", "text", "other"]),
  description: z.string().describe("What is literally visible, e.g. 'Arrow labelled F pointing up the incline'."),
  value: z.string().describe("Exact value as written, or empty string."),
  unit: z.string().describe("Unit as written, or empty string."),
  confidence: z.enum(["high", "medium", "low"]),
});

export const ImageAnalysisSchema = z.object({
  summary: z.string(),
  observations: z.array(ObservationSchema),
  unreadable: z.array(z.object({ description: z.string(), reason: z.string() })),
  inferences: z.array(
    z.object({
      statement: z.string().describe("Something inferred or assumed, NOT directly visible."),
      basis: z.string(),
    }),
  ),
});

// ---------------------------------------------------------------------------

export const SolutionSchema = z.object({
  status: z.enum(["solved", "partially_solved", "needs_information"]),
  problem_restatement: z.string(),
  given: z.array(
    z.object({
      symbol: z.string(),
      quantity: z.string(),
      value: z.string(),
      unit: z.string(),
      source: z.enum(["problem_text", "image", "user_correction"]),
    }),
  ),
  assumptions: z.array(z.object({ statement: z.string(), justification: z.string() })),
  missing_information: z.array(z.object({ item: z.string(), why_needed: z.string() })),
  parts: z.array(
    z.object({
      label: z.string().describe("Part label such as '(a)'; use 'Main' for single-part problems."),
      question: z.string(),
      approach: z.string(),
      steps: z.array(Step),
      final_answer: z.string().describe("Final answer with units, LaTeX allowed in $...$. Empty string if not answerable."),
      answered: z.boolean(),
      unanswered_reason: z.string(),
    }),
  ),
  ai_review: AiReviewSchema,
});

// ---------------------------------------------------------------------------

export const EvalTaskSchema = z.object({
  subdomain: z.object({
    subject: z.string(),
    domain: z.string(),
    subdomain: z.string(),
    rationale: z.string(),
  }),
  polished_prompt: z.string(),
  prompt_changes: z.array(z.string()).describe("Each edit made to the draft and why; must preserve the intended question."),
  image_description: z.object({
    overview: z.string(),
    visible_elements: z.array(z.string()),
    values_and_labels: z.array(z.string()),
    unreadable_or_uncertain: z.array(z.string()),
  }),
  golden_solution: z.array(Step),
  final_answer: z.string(),
  answer_format: z.string(),
  distractors: z.array(z.object({ answer: z.string(), likely_mistake: z.string() })),
  quality_notes: z.array(
    z.object({
      severity: z.enum(["blocker", "warning", "info"]),
      category: z.enum(["ambiguity", "missing_definition", "unreadable_label", "inconsistency", "solvability", "other"]),
      note: z.string(),
      suggestion: z.string(),
    }),
  ),
  ai_review: AiReviewSchema,
});

// ---------------------------------------------------------------------------

export const ResponseReviewSchema = z.object({
  reviews: z.array(
    z.object({
      response_index: z.number().int(),
      verdict: z.enum(["correct", "incorrect", "partially_correct", "cannot_determine"]),
      final_answer_given: z.string(),
      matches_reference_answer: z.enum(["yes", "no", "unclear"]),
      errors: z.array(
        z.object({
          type: z.enum(["arithmetic", "conceptual", "units", "sign", "misread_image", "unjustified_assumption", "incomplete", "format", "other"]),
          location: z.string().describe("Quote or step reference in the model response."),
          description: z.string(),
        }),
      ),
      failure_justification: z.string().describe("Concise justification (2-4 sentences) suitable for an evaluation report. Empty if correct."),
    }),
  ),
  overall_notes: z.string(),
});

export type AiReview = z.infer<typeof AiReviewSchema>;
export type Observation = z.infer<typeof ObservationSchema>;
export type ImageAnalysis = z.infer<typeof ImageAnalysisSchema>;
export type Solution = z.infer<typeof SolutionSchema>;
export type EvalTask = z.infer<typeof EvalTaskSchema>;
export type ResponseReview = z.infer<typeof ResponseReviewSchema>;
