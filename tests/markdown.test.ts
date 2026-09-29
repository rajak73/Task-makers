import { describe, expect, test } from "vitest";
import type { Solution } from "@/lib/ai/schemas";
import { sectionsToMarkdown, solutionSections } from "@/lib/markdown/format";

const check = { status: "pass" as const, notes: "ok" };
const solution: Solution = {
  status: "partially_solved",
  problem_restatement: "Block on incline.",
  given: [{ symbol: "m", quantity: "mass", value: "2.0", unit: "kg", source: "problem_text" }],
  assumptions: [{ statement: "Frictionless", justification: "Not stated" }],
  missing_information: [{ item: "Coefficient of friction", why_needed: "Needed for part (b)" }],
  parts: [
    { label: "(a)", question: "Acceleration", approach: "Newton II", steps: [{ explanation: "Resolve forces", math: "a = g\\sin\\theta" }], final_answer: "$4.9\\ \\text{m/s}^2$", answered: true, unanswered_reason: "" },
    { label: "(b)", question: "Friction force", approach: "", steps: [], final_answer: "", answered: false, unanswered_reason: "μ not given" },
  ],
  ai_review: { arithmetic: check, units: check, signs: check, assumptions: { status: "concern", notes: "friction | assumed" }, answer_follows_from_given: check, summary: "Mostly fine." },
};

describe("solution markdown", () => {
  const sections = solutionSections(solution, null, null);
  const byId = Object.fromEntries(sections.map((s) => [s.id, s.markdown]));

  test("keeps assumptions, missing info, solution, final answer and review in separate sections", () => {
    expect(sections.map((s) => s.id)).toEqual(["assumptions", "missing", "solution", "final", "review"]);
  });
  test("every part appears in the final answer, including unanswered ones", () => {
    expect(byId.final).toContain("(a):** $4.9");
    expect(byId.final).toContain("(b):** _Not answered — μ not given_");
  });
  test("equations render as display math and the output is labelled as an AI suggestion", () => {
    expect(byId.solution).toContain("$$\n   a = g\\sin\\theta\n   $$");
    expect(byId.solution).toContain("AI-generated suggestion");
    expect(byId.review).toContain("not an independent verification");
  });
  test("table cells escape pipes", () => {
    expect(byId.review).toContain("friction \\| assumed");
  });
  test("exports all non-empty sections as one Markdown document", () => {
    const md = sectionsToMarkdown("Problem solution", sections);
    expect(md.startsWith("# Problem solution")).toBe(true);
    expect(md).toContain("## Final answer");
  });
});
