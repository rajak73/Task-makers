"use client";

import { useState } from "react";

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ResultActions({ markdown, filename }: { markdown: string; filename: string }) {
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    setTimeout(() => setCopied("idle"), 2000);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-secondary" onClick={copy}>
        {copied === "ok" ? "Copied" : copied === "fail" ? "Copy failed" : "Copy as Markdown"}
      </button>
      <button type="button" className="btn-secondary" onClick={() => download(`${filename}.md`, markdown, "text/markdown")}>
        Download .md
      </button>
      <button type="button" className="btn-secondary" onClick={() => download(`${filename}.txt`, markdown, "text/plain")}>
        Download .txt
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied === "ok" ? "Copied to clipboard" : ""}
      </span>
    </div>
  );
}
