"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "./actions";
import { Alert } from "@/components/Alert";

export function AuthForm({
  action,
  submitLabel,
  children,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submitLabel: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {children}
      {state?.error && <Alert kind="error">{state.error}</Alert>}
      {state?.message && <Alert kind="success">{state.message}</Alert>}
      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "Please wait…" : submitLabel}
      </button>
    </form>
  );
}

export function Field({ label, name, type = "text", autoComplete, required = true }: { label: string; name: string; type?: string; autoComplete?: string; required?: boolean }) {
  return (
    <div>
      <label htmlFor={name} className="label">
        {label}
      </label>
      <input id={name} name={name} type={type} autoComplete={autoComplete} required={required} className="input" />
    </div>
  );
}
