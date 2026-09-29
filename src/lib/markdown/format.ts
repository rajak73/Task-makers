import type { AiReview, EvalTask, ImageAnalysis, Observation, ResponseReview, Solution } from "@/lib/ai/schemas";

/** An editable block of Markdown (with $…$ / $$…$$ math) shown in the UI. */
export type Section = { id: string; title: string; markdown: string };

const DISCLAIMER =
  "> AI-generated suggestion. Review every step, value and unit before relying on it. The self-review below is an AI check, not an independent verification.";

function mathBlock(latex: string): string {
  const t = latex.trim();
  if (!t) return "";
  return `$$\n${t.replace(/^\$+|\$+$/g, "")}\n$$`;
}

function steps(list: { explanation: string; math: string }[]): string {
  return list
    .map((s, i) => [`${i + 1}. ${s.explanation}`, s.math.trim() ? `\n${indent(mathBlock(s.math))}` : ""].join(""))
    .join("\n");
}

function indent(s: string) {
  return s
    .split("\n")
    .map((l) => `   ${l}`)
    .join("\n");
}

const CHECK_ICON: Record<string, string> = { pass: "✓ pass", concern: "⚠ concern", not_checked: "– not checked" };

export function reviewMarkdown(r: AiReview): string {
  const rows: [string, AiReview["arithmetic"]][] = [
    ["Arithmetic", r.arithmetic],
    ["Units", r.units],
    ["Signs / directions", r.signs],
    ["Assumptions", r.assumptions],
    ["Answer follows from given info", r.answer_follows_from_given],
  ];
  return [
    "_AI self-review — not an independent verification._",
    "",
    "| Check | Result | Notes |",
    "|---|---|---|",
    ...rows.map(([name, c]) => `| ${name} | ${CHECK_ICON[c.status] ?? c.status} | ${c.notes.replace(/\|/g, "\\|").replace(/\n/g, " ")} |`),
    "",
    r.summary,
  ].join("\n");
}

export function observationsMarkdown(obs: Observation[], unreadable: ImageAnalysis["unreadable"] = []): string {
  const lines = obs.map(
    (o) =>
      `- **${o.kind}**: ${o.description}${o.value ? ` — value: ${o.value}` : ""}${o.unit ? ` ${o.unit}` : ""}${o.confidence !== "high" ? ` _(confidence: ${o.confidence})_` : ""}`,
  );
  if (unreadable.length) {
    lines.push("", "**Unreadable / uncertain:**", ...unreadable.map((u) => `- ${u.description} — ${u.reason}`));
  }
  return lines.join("\n") || "_No image observations._";
}

export function solutionSections(sol: Solution, observations: Observation[] | null, analysis: ImageAnalysis | null): Section[] {
  const sections: Section[] = [];

  if (observations && observations.length) {
    sections.push({
      id: "observations",
      title: "Image observations (user-reviewed)",
      markdown: observationsMarkdown(observations, analysis?.unreadable ?? []),
    });
  }

  const assumptions = sol.assumptions.map((a) => `- ${a.statement}${a.justification ? ` — _${a.justification}_` : ""}`);
  sections.push({
    id: "assumptions",
    title: "Assumptions & inferences",
    markdown: assumptions.join("\n") || "_No assumptions were needed._",
  });

  if (sol.missing_information.length) {
    sections.push({
      id: "missing",
      title: "Missing or ambiguous information",
      markdown: sol.missing_information.map((m) => `- **${m.item}** — ${m.why_needed}`).join("\n"),
    });
  }

  const given = sol.given.length
    ? [
        "| Symbol | Quantity | Value | Unit | Source |",
        "|---|---|---|---|---|",
        ...sol.given.map((g) => `| ${g.symbol ? `$${g.symbol}$` : ""} | ${g.quantity} | ${g.value} | ${g.unit} | ${g.source.replace("_", " ")} |`),
      ].join("\n")
    : "";

  const parts = sol.parts.map((p) =>
    [
      `### ${p.label}${p.question ? ` — ${p.question}` : ""}`,
      p.approach ? `**Approach:** ${p.approach}` : "",
      steps(p.steps),
      p.answered ? "" : `**Not answered:** ${p.unanswered_reason}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
  );

  sections.push({
    id: "solution",
    title: "Solution",
    markdown: [DISCLAIMER, sol.problem_restatement, given ? `**Given**\n\n${given}` : "", ...parts].filter(Boolean).join("\n\n"),
  });

  sections.push({
    id: "final",
    title: "Final answer",
    markdown:
      sol.parts
        .map((p) => `- **${p.label}:** ${p.answered && p.final_answer ? p.final_answer : `_Not answered — ${p.unanswered_reason || "insufficient information"}_`}`)
        .join("\n") || "_No final answer._",
  });

  sections.push({ id: "review", title: "AI self-review", markdown: reviewMarkdown(sol.ai_review) });
  return sections;
}

export function evalTaskSections(t: EvalTask): Section[] {
  const img = t.image_description;
  const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : "_None._");
  return [
    {
      id: "subdomain",
      title: "Suggested subdomain",
      markdown: `**${t.subdomain.subject} › ${t.subdomain.domain} › ${t.subdomain.subdomain}**\n\n${t.subdomain.rationale}`,
    },
    {
      id: "prompt",
      title: "Polished task prompt",
      markdown: t.polished_prompt + (t.prompt_changes.length ? `\n\n---\n\n**Changes from the draft**\n\n${list(t.prompt_changes)}` : ""),
    },
    {
      id: "image",
      title: "Image description",
      markdown: [
        img.overview,
        `**Visible elements**\n\n${list(img.visible_elements)}`,
        `**Values and labels**\n\n${list(img.values_and_labels)}`,
        `**Unreadable or uncertain**\n\n${list(img.unreadable_or_uncertain)}`,
      ].join("\n\n"),
    },
    { id: "golden", title: "Golden solution", markdown: `${DISCLAIMER}\n\n${steps(t.golden_solution)}` },
    { id: "final", title: "Final answer", markdown: `${t.final_answer}\n\n_Format: ${t.answer_format}_` },
    {
      id: "distractors",
      title: `Distractors (${t.distractors.length})`,
      markdown:
        (t.distractors.length !== 5 ? `> ⚠ Expected 5 distractors, got ${t.distractors.length}. Add or remove to reach five.\n\n` : "") +
        t.distractors.map((d, i) => `${i + 1}. **${d.answer}** — ${d.likely_mistake}`).join("\n"),
    },
    {
      id: "quality",
      title: "Quality notes",
      markdown: t.quality_notes.length
        ? t.quality_notes
            .map((q) => `- **[${q.severity}] ${q.category.replace(/_/g, " ")}:** ${q.note}${q.suggestion ? `\n  - _Suggestion:_ ${q.suggestion}` : ""}`)
            .join("\n")
        : "_No issues found by the AI review. Still check the task yourself._",
    },
    { id: "review", title: "AI self-review", markdown: reviewMarkdown(t.ai_review) },
  ];
}

/** Empty templates so the workspace stays usable for manual drafting without AI. */
export function emptyEvalSections(): Section[] {
  return [
    { id: "subdomain", title: "Suggested subdomain", markdown: "" },
    { id: "prompt", title: "Polished task prompt", markdown: "" },
    { id: "image", title: "Image description", markdown: "" },
    { id: "golden", title: "Golden solution", markdown: "" },
    { id: "final", title: "Final answer", markdown: "" },
    { id: "distractors", title: "Distractors (5)", markdown: "1. \n2. \n3. \n4. \n5. " },
    { id: "quality", title: "Quality notes", markdown: "" },
  ];
}

export function emptySolveSections(): Section[] {
  return [
    { id: "observations", title: "Image observations", markdown: "" },
    { id: "assumptions", title: "Assumptions & inferences", markdown: "" },
    { id: "solution", title: "Solution", markdown: "" },
    { id: "final", title: "Final answer", markdown: "" },
  ];
}

export function reviewSections(r: ResponseReview): Section[] {
  const sections: Section[] = r.reviews.map((rev) => ({
    id: `response-${rev.response_index}`,
    title: `Model response ${rev.response_index} — ${rev.verdict.replace(/_/g, " ")}`,
    markdown: [
      `**Final answer given:** ${rev.final_answer_given || "_none found_"}  `,
      `**Matches reference:** ${rev.matches_reference_answer}`,
      rev.errors.length
        ? `**Errors**\n\n${rev.errors.map((e) => `- **${e.type.replace(/_/g, " ")}** at _${e.location}_: ${e.description}`).join("\n")}`
        : "**Errors:** none identified.",
      rev.failure_justification ? `**Failure justification**\n\n${rev.failure_justification}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  }));
  if (r.overall_notes) sections.push({ id: "overall", title: "Overall notes", markdown: r.overall_notes });
  return sections;
}

export function sectionsToMarkdown(title: string, sections: Section[]): string {
  return [`# ${title}`, ...sections.filter((s) => s.markdown.trim()).map((s) => `## ${s.title}\n\n${s.markdown.trim()}`)].join("\n\n") + "\n";
}
