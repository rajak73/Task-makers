"use client";

/* eslint-disable @next/next/no-img-element -- previews are local data URLs */
import { useId, useRef, useState } from "react";
import { ACCEPTED_TYPES, checkFile, readImage, type SelectedImage } from "@/lib/client/image";

export function ImageDropzone({
  image,
  onChange,
  disabled,
}: {
  image: SelectedImage | null;
  onChange: (img: SelectedImage | null) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  async function handle(file: File | undefined) {
    if (!file) return;
    const problem = checkFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    try {
      onChange(await readImage(file));
    } catch {
      setError("Could not read the file.");
    }
  }

  const input = (
    <input
      ref={inputRef}
      id={id}
      type="file"
      accept={ACCEPTED_TYPES.join(",")}
      className="sr-only"
      disabled={disabled}
      onChange={(e) => {
        void handle(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );

  return (
    <div>
      <span className="label">Image (optional)</span>
      {image ? (
        <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
          <img src={image.previewUrl} alt={`Preview of ${image.name}`} className="max-h-64 w-auto max-w-full rounded border border-border object-contain" />
          <div className="flex flex-col gap-2 text-sm">
            <p className="break-all font-medium">{image.name}</p>
            <p className="text-muted">{(image.size / 1024).toFixed(0)} KB · {image.mediaType}</p>
            <div className="flex gap-2">
              {input}
              <button type="button" className="btn-secondary" onClick={() => inputRef.current?.click()} disabled={disabled}>
                Replace
              </button>
              <button type="button" className="btn-secondary" onClick={() => onChange(null)} disabled={disabled}>
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) void handle(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center text-sm transition-colors ${
            dragging ? "border-accent bg-accent/5" : "border-border bg-surface"
          }`}
        >
          {input}
          <p>Drag and drop a diagram, graph or photo of the problem</p>
          <button type="button" className="btn-secondary" onClick={() => inputRef.current?.click()} disabled={disabled}>
            Choose file
          </button>
          <p className="text-xs text-muted">PNG, JPEG, WebP or GIF · up to 5 MB · not stored</p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
