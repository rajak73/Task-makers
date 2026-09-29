"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { ACTION_COSTS } from "@/config/billing";
import type { ImageAnalysis, Observation, Solution } from "@/lib/ai/schemas";
import { ApiError, newRequestId, notifyCreditsChanged, postJson, type AiResponse } from "@/lib/client/api";
import { toPayload, type SelectedImage } from "@/lib/client/image";
import { emptySolveSections, sectionsToMarkdown, solutionSections, type Section } from "@/lib/markdown/format";
import { Alert, Spinner } from "../Alert";
import { AiSetupNotice } from "../AiSetupNotice";
import { EditableSection } from "../EditableSection";
import { ImageDropzone } from "../ImageDropzone";
import { ObservationEditor, type Inference } from "../ObservationEditor";
import { ResultActions } from "../ResultActions";
import { AiMetaLine, ErrorAlert } from "./shared";

type Busy = null | "analyze" | "solve";

export function SolveWorkspace({ aiEnabled }: { aiEnabled: boolean }) {
  const [subject, setSubject] = useState<"physics" | "mathematics">("physics");
  const [problem, setProblem] = useState("");
  const [image, setImage] = useState<SelectedImage | null>(null);

  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [inferences, setInferences] = useState<Inference[]>([]);

  const [sections, setSections] = useState<Section[]>(aiEnabled ? [] : emptySolveSections());
  const [status, setStatus] = useState<Solution["status"] | null>(null);
  const [meta, setMeta] = useState<AiResponse<unknown>["meta"] | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const inFlight = useRef(false);

  const markdown = useMemo(() => sectionsToMarkdown("Problem solution", [{ id: "problem", title: "Problem", markdown: problem }, ...sections]), [problem, sections]);

  function changeImage(img: SelectedImage | null) {
    setImage(img);
    setAnalysis(null);
    setObservations([]);
    setInferences([]);
  }

  async function run<T>(kind: Exclude<Busy, null>, url: string, body: Record<string, unknown>): Promise<AiResponse<T> | null> {
    if (inFlight.current) return null; // guard against double submission
    inFlight.current = true;
    setBusy(kind);
    setError(null);
    try {
      const res = await postJson<AiResponse<T>>(url, { ...body, requestId: newRequestId() });
      setMeta(res.meta);
      notifyCreditsChanged(res.meta.balance);
      return res;
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, "Unexpected error."));
      return null;
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function analyze() {
    if (!image) return;
    const res = await run<ImageAnalysis>("analyze", "/api/ai/analyze-image", { subject, problem, image: toPayload(image) });
    if (!res) return;
    setAnalysis(res.data);
    setObservations(res.data.observations);
    setInferences(res.data.inferences.map((i) => ({ ...i, confirmed: false })));
  }

  async function solve() {
    const res = await run<Solution>("solve", "/api/ai/solve", {
      subject,
      problem,
      image: toPayload(image),
      observations: analysis ? observations.filter((o) => o.description.trim() || o.value.trim()) : undefined,
      confirmedAssumptions: inferences.filter((i) => i.confirmed).map((i) => i.statement),
    });
    if (!res) return;
    setStatus(res.data.status);
    setSections(solutionSections(res.data, analysis ? observations : null, analysis));
  }

  const canSolve = problem.trim().length > 0 || image !== null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col gap-4">
        {!aiEnabled && <AiSetupNotice />}
        <div>
          <label htmlFor="subject" className="label">
            Subject
          </label>
          <select id="subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value as typeof subject)} disabled={!!busy}>
            <option value="physics">Physics</option>
            <option value="mathematics">Mathematics</option>
          </select>
        </div>
        <div>
          <label htmlFor="problem" className="label">
            Problem
          </label>
          <textarea
            id="problem"
            className="input min-h-44"
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            disabled={!!busy}
            placeholder={"e.g. A 2.0 kg block slides down a 30° incline from rest…\n(a) Find its acceleration.\n(b) Find its speed after 3.0 m."}
          />
          <p className="mt-1 text-xs text-muted">Multi-part problems are fine; every part will be answered. LaTeX like $v_0$ is supported.</p>
        </div>
        <ImageDropzone image={image} onChange={changeImage} disabled={!!busy} />

        {aiEnabled && (
          <div className="flex flex-wrap gap-2">
            {image && (
              <button type="button" className="btn-secondary" onClick={analyze} disabled={!!busy}>
                {busy === "analyze" ? <Spinner label="Reading image…" /> : `1. Read image (${ACTION_COSTS.analyze_image} credit)`}
              </button>
            )}
            <button type="button" className="btn-primary" onClick={solve} disabled={!!busy || !canSolve}>
              {busy === "solve" ? <Spinner label="Solving…" /> : `${image ? "2. " : ""}Solve (${ACTION_COSTS.solve} credits)`}
            </button>
          </div>
        )}
        {aiEnabled && image && !analysis && !busy && (
          <p className="text-xs text-muted">Tip: read the image first to check and correct what Claude sees before it solves.</p>
        )}
        {error && <ErrorAlert error={error} />}

        {analysis && (
          <ObservationEditor
            observations={observations}
            onObservationsChange={setObservations}
            inferences={inferences}
            onInferencesChange={setInferences}
            unreadable={analysis.unreadable}
            summary={analysis.summary}
            disabled={!!busy}
          />
        )}
      </div>

      <div className="flex flex-col gap-4" aria-live="polite" aria-busy={busy === "solve"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Solution</h2>
          {sections.length > 0 && <ResultActions markdown={markdown} filename="solution" />}
        </div>
        {busy === "solve" && (
          <div className="card p-6 text-sm text-muted">
            <Spinner label="Claude is working through the problem. This can take a minute for multi-part problems…" />
          </div>
        )}
        {!busy && sections.length === 0 && (
          <div className="card p-6 text-sm text-muted">
            Enter a problem (and optionally an image), then choose <strong>Solve</strong>. The solution appears here with separate sections for
            observations, assumptions, working, the final answer and an AI self-review. Every section is editable.
          </div>
        )}
        {status === "needs_information" && (
          <Alert kind="warning" title="More information needed">
            Claude could not answer from the information given. See “Missing or ambiguous information” below, update the problem, and solve again.
          </Alert>
        )}
        {status === "partially_solved" && (
          <Alert kind="warning" title="Partially solved">
            Some parts could not be answered from the information given. See the sections below.
          </Alert>
        )}
        {meta && sections.length > 0 && <AiMetaLine meta={meta} />}
        {sections.map((s, i) => (
          <EditableSection
            key={s.id}
            title={s.title}
            markdown={s.markdown}
            tone={s.id === "final" ? "final" : s.id === "missing" ? "warning" : undefined}
            startEditing={!aiEnabled}
            onChange={(v) => setSections((prev) => prev.map((x, j) => (j === i ? { ...x, markdown: v } : x)))}
          />
        ))}
        {sections.length > 0 && !aiEnabled && (
          <p className="text-xs text-muted">
            Manual mode. <Link href="/pricing" className="underline">About credits</Link>
          </p>
        )}
      </div>
    </div>
  );
}
