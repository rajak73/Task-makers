import type { ReactNode } from "react";
import { Alert } from "@/components/Alert";
import { isSupabaseConfigured } from "@/lib/env";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 px-4 py-16">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {!isSupabaseConfigured() && (
        <Alert kind="warning" title="Authentication not configured">
          Set <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code>, run the
          database migration, and restart. See the README.
        </Alert>
      )}
      <div className="card p-6">{children}</div>
    </div>
  );
}
