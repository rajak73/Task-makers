"use client";

import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

export function MarkdownView({ markdown, empty = "Nothing here yet." }: { markdown: string; empty?: string }) {
  if (!markdown.trim()) return <p className="text-sm italic text-muted">{empty}</p>;
  return (
    <div className="prose-math text-sm">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: "ignore" }]]}>
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
