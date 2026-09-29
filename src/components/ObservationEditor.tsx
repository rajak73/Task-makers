"use client";

import type { ImageAnalysis, Observation } from "@/lib/ai/schemas";

const KINDS: Observation["kind"][] = ["label", "value", "unit", "axis", "arrow", "relationship", "diagram_element", "text", "other"];

export type Inference = ImageAnalysis["inferences"][number] & { confirmed: boolean };

/**
 * Lets the user correct what Claude read from the image before solving.
 * Observations (visible) and inferences (assumed) are kept visually separate.
 */
export function ObservationEditor({
  observations,
  onObservationsChange,
  inferences,
  onInferencesChange,
  unreadable,
  summary,
  disabled,
}: {
  observations: Observation[];
  onObservationsChange: (o: Observation[]) => void;
  inferences: Inference[];
  onInferencesChange: (i: Inference[]) => void;
  unreadable: ImageAnalysis["unreadable"];
  summary: string;
  disabled?: boolean;
}) {
  const update = (idx: number, patch: Partial<Observation>) =>
    onObservationsChange(observations.map((o, i) => (i === idx ? { ...o, ...patch } : o)));

  return (
    <div className="flex flex-col gap-4">
      {summary && <p className="text-sm text-muted">{summary}</p>}

      <section className="card" aria-labelledby="obs-title">
        <header className="flex items-center justify-between border-b border-border px-4 py-2">
          <h3 id="obs-title" className="text-sm font-semibold">
            Image observations <span className="font-normal text-muted">— what is visibly in the image</span>
          </h3>
          <button
            type="button"
            className="btn-ghost px-2 py-1 text-xs"
            disabled={disabled}
            onClick={() =>
              onObservationsChange([
                ...observations,
                { id: `u${Date.now()}`, kind: "value", description: "", value: "", unit: "", confidence: "high" },
              ])
            }
          >
            + Add row
          </button>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Kind</th>
                <th className="px-3 py-2 font-medium">Description</th>
                <th className="px-3 py-2 font-medium">Value</th>
                <th className="px-3 py-2 font-medium">Unit</th>
                <th className="px-3 py-2 font-medium">Confidence</th>
                <th className="px-3 py-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {observations.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center italic text-muted">
                    No observations. Add rows for anything the image shows.
                  </td>
                </tr>
              )}
              {observations.map((o, i) => (
                <tr key={o.id} className={`border-t border-border ${o.confidence === "low" ? "bg-amber-50 dark:bg-amber-950/40" : ""}`}>
                  <td className="px-3 py-1.5">
                    <select
                      aria-label={`Kind for observation ${i + 1}`}
                      className="input py-1"
                      value={o.kind}
                      disabled={disabled}
                      onChange={(e) => update(i, { kind: e.target.value as Observation["kind"] })}
                    >
                      {KINDS.map((k) => (
                        <option key={k} value={k}>
                          {k.replace("_", " ")}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="min-w-64 px-3 py-1.5">
                    <input aria-label={`Description for observation ${i + 1}`} className="input py-1" value={o.description} disabled={disabled} onChange={(e) => update(i, { description: e.target.value })} />
                  </td>
                  <td className="min-w-24 px-3 py-1.5">
                    <input aria-label={`Value for observation ${i + 1}`} className="input py-1 font-mono" value={o.value} disabled={disabled} onChange={(e) => update(i, { value: e.target.value })} />
                  </td>
                  <td className="min-w-20 px-3 py-1.5">
                    <input aria-label={`Unit for observation ${i + 1}`} className="input py-1 font-mono" value={o.unit} disabled={disabled} onChange={(e) => update(i, { unit: e.target.value })} />
                  </td>
                  <td className="px-3 py-1.5 text-xs text-muted">{o.confidence}</td>
                  <td className="px-3 py-1.5">
                    <button
                      type="button"
                      className="btn-ghost px-2 py-1 text-xs"
                      aria-label={`Remove observation ${i + 1}`}
                      disabled={disabled}
                      onClick={() => onObservationsChange(observations.filter((_, j) => j !== i))}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {unreadable.length > 0 && (
        <section className="card border-amber-400 px-4 py-3" aria-labelledby="unreadable-title">
          <h3 id="unreadable-title" className="text-sm font-semibold">
            Unreadable or uncertain
          </h3>
          <p className="mb-2 text-xs text-muted">Claude could not read these reliably. Add a corrected row above if you know the value.</p>
          <ul className="list-disc pl-5 text-sm">
            {unreadable.map((u, i) => (
              <li key={i}>
                {u.description} — <span className="text-muted">{u.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card px-4 py-3" aria-labelledby="inf-title">
        <h3 id="inf-title" className="text-sm font-semibold">
          Assumptions &amp; inferences <span className="font-normal text-muted">— not directly visible</span>
        </h3>
        <p className="mb-2 text-xs text-muted">Tick the ones you agree with. Only ticked assumptions are passed to the solver as confirmed.</p>
        {inferences.length === 0 ? (
          <p className="text-sm italic text-muted">None.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {inferences.map((inf, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <input
                  id={`inf-${i}`}
                  type="checkbox"
                  className="mt-1"
                  checked={inf.confirmed}
                  disabled={disabled}
                  onChange={(e) => onInferencesChange(inferences.map((x, j) => (j === i ? { ...x, confirmed: e.target.checked } : x)))}
                />
                <label htmlFor={`inf-${i}`}>
                  {inf.statement} <span className="text-muted">— {inf.basis}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
