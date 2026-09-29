"use client";

import { useId, useState } from "react";
import { MarkdownView } from "./MarkdownView";

export function EditableSection({
  title,
  markdown,
  onChange,
  startEditing = false,
  tone,
}: {
  title: string;
  markdown: string;
  onChange: (value: string) => void;
  startEditing?: boolean;
  tone?: "final" | "warning";
}) {
  const [editing, setEditing] = useState(startEditing);
  const id = useId();
  const border = tone === "final" ? "border-accent" : tone === "warning" ? "border-amber-500" : "border-border";

  return (
    <section className={`card border ${border}`} aria-labelledby={`${id}-title`}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h3 id={`${id}-title`} className="text-sm font-semibold">
          {title}
        </h3>
        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setEditing((e) => !e)} aria-pressed={editing}>
          {editing ? "Preview" : "Edit"}
        </button>
      </header>
      <div className="px-4 py-3">
        {editing ? (
          <>
            <label htmlFor={`${id}-editor`} className="sr-only">
              Edit {title} (Markdown with $…$ math)
            </label>
            <textarea
              id={`${id}-editor`}
              className="input min-h-40 font-mono text-xs"
              value={markdown}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Markdown with LaTeX math: inline $F = ma$, display $$v^2 = u^2 + 2as$$"
            />
          </>
        ) : (
          <MarkdownView markdown={markdown} empty="Empty — click Edit to write this section." />
        )}
      </div>
    </section>
  );
}
