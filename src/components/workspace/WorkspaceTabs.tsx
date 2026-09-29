"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/workspace/solve", label: "Solve a Problem" },
  { href: "/workspace/eval", label: "Create or Review an Evaluation Task" },
];

export function WorkspaceTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Workflows" className="flex gap-1 overflow-x-auto border-b border-border">
      {TABS.map((t) => {
        const active = pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
              active ? "border-accent text-foreground" : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
