"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function UserMenu({ email, initialCredits }: { email: string; initialCredits: number | null }) {
  const [open, setOpen] = useState(false);
  const [credits, setCredits] = useState(initialCredits);
  const ref = useRef<HTMLDivElement>(null);

  // Sync with fresh server data after router.refresh().
  const [prevInitial, setPrevInitial] = useState(initialCredits);
  if (prevInitial !== initialCredits) {
    setPrevInitial(initialCredits);
    setCredits(initialCredits);
  }

  useEffect(() => {
    const onCredits = (e: Event) => {
      const detail = (e as CustomEvent<number | undefined>).detail;
      if (typeof detail === "number") setCredits(detail);
      else
        fetch("/api/account")
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => j && setCredits(j.credits))
          .catch(() => {});
    };
    window.addEventListener("credits-changed", onCredits);
    return () => window.removeEventListener("credits-changed", onCredits);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="btn-secondary"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="user-menu"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="rounded bg-background px-1.5 py-0.5 font-mono text-xs" aria-label={`${credits ?? "unknown"} credits`}>
          {credits ?? "–"} cr
        </span>
        <span className="hidden max-w-40 truncate sm:inline">{email}</span>
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div id="user-menu" className="card absolute right-0 z-20 mt-2 w-64 p-2 shadow-lg">
          <div className="border-b border-border px-2 pb-2">
            <p className="truncate text-sm font-medium">{email}</p>
            <p className="text-xs text-muted">{credits ?? "–"} credits remaining</p>
          </div>
          <nav className="flex flex-col py-1 text-sm" aria-label="Account">
            <Link href="/account" className="rounded px-2 py-1.5 hover:bg-background" onClick={() => setOpen(false)}>
              Account details
            </Link>
            <Link href="/billing" className="rounded px-2 py-1.5 hover:bg-background" onClick={() => setOpen(false)}>
              Billing history
            </Link>
            <Link href="/pricing" className="rounded px-2 py-1.5 hover:bg-background" onClick={() => setOpen(false)}>
              Buy credits
            </Link>
            <Link href="/workspace/solve" className="rounded px-2 py-1.5 hover:bg-background sm:hidden" onClick={() => setOpen(false)}>
              Solve a problem
            </Link>
            <Link href="/workspace/eval" className="rounded px-2 py-1.5 hover:bg-background sm:hidden" onClick={() => setOpen(false)}>
              Evaluation tasks
            </Link>
          </nav>
          <form action="/auth/signout" method="post" className="border-t border-border pt-1">
            <button type="submit" className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-background">
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
