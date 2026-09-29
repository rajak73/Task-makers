"use client";

import { useMemo, useRef, useState } from "react";
import { ACTION_COSTS } from "@/config/billing";
import type { EvalTask, ResponseReview } from "@/lib/ai/schemas";
import { ApiError, newRequestId, notifyCreditsChanged, postJson, type AiResponse } from "@/lib/client/api";
import { toPayload, type SelectedImage } from "@/lib/client/image";
import { emptyEvalSections, evalTaskSections, reviewSections, sectionsToMarkdown, type Section } from "@/lib/markdown/format";
import { Alert, Spinner } from "../Alert";
import { AiSetupNotice } from "../AiSetupNotice";
import { EditableSection } from "../EditableSection";
import { ImageDropzone } from "../ImageDropzone";
import { ResultActions } from "../ResultActions";
import { AiMetaLine, ErrorAlert } from "./shared";

const MAX_RESPONSES = 5;
const CHANGES_MARKER = "\n\n---\n\n**Changes from the draft**";

type Busy = null | "generate" | "review";

function sectionText(sections: Section[], id: string) {
  const md = sections.find((s) => s.id === id)?.markdown ?? "";
  return id === "prompt" ? md.split(CHANGES_MARKER)[0].trim() : md.trim();
}

export function EvalWorkspace({ aiEnabled }: { aiEnabled: boolean }) {
  const [subject, setSubject] = useState<"physics" | "mathematics">("physics");
  const [topic, setTopic] = useState("");
  const [answerFormat, setAnswerFormat] = useState("");
  const [draftPrompt, setDraftPrompt] = useState("");
  const [instructions, setInstructions] = useState("");
  const [image, setImage] = useState<SelectedImage | null>(null);

  const [sections, setSections] = useState<Section[]>(aiEnabled ? [] : emptyEvalSections());
  const [responses, setResponses] = useState<string[]>([""]);
  const [review, setReview] = useState<Section[]>([]);

  const [meta, setMeta] = useState<AiResponse<unknown>["meta"] | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ where: Exclude<Busy, null>; err: ApiError } | null>(null);
  const inFlight = useRef(false);

  const taskMarkdown = useMemo(() => sectionsToMarkdown("Evaluation task", sections), [sections]);
  const reviewMarkdown = useMemo(() => sectionsToMarkdown("Model response review", review), [review]);

  async function run<T>(kind: Exclude<Busy, null>, url: string, body: Record<string, unknown>) {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(kind);
    setError(null);
    try {
      const res = await postJson<AiResponse<T>>(url, { ...body, requestId: newRequestId() });
      setMeta(res.meta);
      notifyCreditsChanged(res.meta.balance);
      return res;
    } catch (err) {
      setError({ where: kind, err: err instanceof ApiError ? err : new ApiError(0, "Unexpected error.") });
      return null;
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function generate() {
    const res = await run<EvalTask>("generate", "/api/ai/eval-task", {
      subject,
      topic,
      answerFormat,
      draftPrompt,
      instructions,
      image: toPayload(image),
    });
    if (res) setSections(evalTaskSections(res.data));
  }

  const taskPrompt = sectionText(sections, "prompt") || draftPrompt.trim();
  const referenceAnswer = sectionText(sections, "final");
  const filledResponses = responses.map((r) => r.trim()).filter(Boolean);

  async function runReview() {
    const res = await run<ResponseReview>("review", "/api/ai/review-responses", {
      taskPrompt,
      referenceSolution: sectionText(sections, "golden"),
      referenceAnswer,
      image: toPayload(image),
      responses: filledResponses,
    });
    if (res) setReview(reviewSections(res.data));
  }

  const reviewBlocker = !taskPrompt
    ? "Add a task prompt first."
    : !referenceAnswer
      ? "Add a final answer to the task first (generate it or type it in the Final answer section)."
      : filledResponses.length === 0
        ? "Paste at least one model response."
        : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-4">
          {!aiEnabled && <AiSetupNotice />}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="e-subject" className="label">
                Subject
              </label>
              <select id="e-subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value as typeof subject)} disabled={!!busy}>
                <option value="physics">Physics</option>
                <option value="mathematics">Mathematics</option>
              </select>
            </div>
            <div>
              <label htmlFor="e-topic" className="label">
                Topic
              </label>
              <input id="e-topic" className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Projectile motion" disabled={!!busy} />
            </div>
          </div>
          <div>
            <label htmlFor="e-draft" className="label">
              Draft prompt
            </label>
            <textarea
              id="e-draft"
              className="input min-h-40"
              value={draftPrompt}
              onChange={(e) => setDraftPrompt(e.target.value)}
              disabled={!!busy}
              placeholder="The question you want to ask, in your own words. Your intended question is preserved."
            />
          </div>
          <div>
            <label htmlFor="e-format" className="label">
              Answer format
            </label>
            <input
              id="e-format"
              className="input"
              value={answerFormat}
              onChange={(e) => setAnswerFormat(e.target.value)}
              placeholder="e.g. Numeric value in m/s to 3 significant figures"
              disabled={!!busy}
            />
          </div>
          <div>
            <label htmlFor="e-instr" className="label">
              Additional instructions <span className="font-normal text-muted">(optional)</span>
            </label>
            <textarea
              id="e-instr"
              className="input min-h-20"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. Target difficulty: first-year undergraduate. Avoid calculus."
              disabled={!!busy}
            />
          </div>
          <ImageDropzone image={image} onChange={setImage} disabled={!!busy} />
          {aiEnabled && (
            <div>
              <button type="button" className="btn-primary" onClick={generate} disabled={!!busy || !draftPrompt.trim()}>
                {busy === "generate" ? <Spinner label="Drafting task…" /> : `Draft evaluation task (${ACTION_COSTS.eval_task} credits)`}
              </button>
            </div>
          )}
          {error?.where === "generate" && <ErrorAlert error={error.err} />}
        </div>

        <div className="flex flex-col gap-4" aria-live="polite" aria-busy={busy === "generate"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Evaluation task</h2>
            {sections.length > 0 && <ResultActions markdown={taskMarkdown} filename="evaluation-task" />}
          </div>
          {busy === "generate" && (
            <div className="card p-6 text-sm text-muted">
              <Spinner label="Claude is refining the prompt, solving it and writing distractors…" />
            </div>
          )}
          {!busy && sections.length === 0 && (
            <div className="card p-6 text-sm text-muted">
              Enter a draft prompt and choose <strong>Draft evaluation task</strong>. You will get a polished prompt, an image description, a golden
              solution, the final answer, five distractors and quality notes, all editable.
            </div>
          )}
          {meta && sections.length > 0 && aiEnabled && <AiMetaLine meta={meta} />}
          {sections.map((s, i) => (
            <EditableSection
              key={s.id}
              title={s.title}
              markdown={s.markdown}
              tone={s.id === "final" ? "final" : s.id === "quality" && /\[blocker\]/.test(s.markdown) ? "warning" : undefined}
              startEditing={!aiEnabled}
              onChange={(v) => setSections((prev) => prev.map((x, j) => (j === i ? { ...x, markdown: v } : x)))}
            />
          ))}
        </div>
      </div>

      <section className="flex flex-col gap-4 border-t border-border pt-6" aria-labelledby="review-title">
        <div>
          <h2 id="review-title" className="text-lg font-semibold">
            Review model responses
          </h2>
          <p className="text-sm text-muted">
            Paste responses from the models you are evaluating. Each is compared with the task prompt, image, golden solution and final answer
            above. Only pasted text is assessed.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="flex flex-col gap-3">
            {responses.map((r, i) => (
              <div key={i}>
                <div className="flex items-center justify-between">
                  <label htmlFor={`resp-${i}`} className="label">
                    Model response {i + 1}
                  </label>
                  {responses.length > 1 && (
                    <button
                      type="button"
                      className="btn-ghost px-2 py-1 text-xs"
                      onClick={() => setResponses((prev) => prev.filter((_, j) => j !== i))}
                      disabled={!!busy}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <textarea
                  id={`resp-${i}`}
                  className="input min-h-32 font-mono text-xs"
                  value={r}
                  onChange={(e) => setResponses((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                  disabled={!!busy}
                  placeholder="Paste the full model response here."
                />
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {responses.length < MAX_RESPONSES && (
                <button type="button" className="btn-secondary" onClick={() => setResponses((p) => [...p, ""])} disabled={!!busy}>
                  + Add response
                </button>
              )}
              {aiEnabled && (
                <button type="button" className="btn-primary" onClick={runReview} disabled={!!busy || !!reviewBlocker}>
                  {busy === "review" ? <Spinner label="Reviewing…" /> : `Review responses (${ACTION_COSTS.review_responses} credits)`}
                </button>
              )}
            </div>
            {aiEnabled && reviewBlocker && <p className="text-xs text-muted">{reviewBlocker}</p>}
            {error?.where === "review" && <ErrorAlert error={error.err} />}
          </div>
          <div className="flex flex-col gap-4" aria-live="polite" aria-busy={busy === "review"}>
            {review.length > 0 && (
              <>
                <div className="flex justify-end">
                  <ResultActions markdown={reviewMarkdown} filename="model-response-review" />
                </div>
                <Alert kind="info">AI review of the pasted responses. Confirm each identified error before using the justification.</Alert>
              </>
            )}
            {busy === "review" && (
              <div className="card p-6 text-sm text-muted">
                <Spinner label="Comparing responses against the task…" />
              </div>
            )}
            {!busy && review.length === 0 && (
              <div className="card p-6 text-sm text-muted">Review results with specific errors and a draft failure justification appear here.</div>
            )}
            {review.map((s, i) => (
              <EditableSection
                key={s.id}
                title={s.title}
                markdown={s.markdown}
                onChange={(v) => setReview((prev) => prev.map((x, j) => (j === i ? { ...x, markdown: v } : x)))}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
