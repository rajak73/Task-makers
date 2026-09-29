import Link from "next/link";
import { FREE_TIER_CREDITS } from "@/config/billing";
import { isGoogleAuthEnabled } from "@/lib/env";
import { signInWithGoogle, signUp } from "../actions";
import { AuthForm, Field } from "../AuthForm";
import { AuthShell } from "../AuthShell";

export const metadata = { title: "Create account · Math & Physics Task Studio" };

export default function SignupPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle={<>Includes {FREE_TIER_CREDITS} free credits. Already registered? <Link href="/login" className="underline">Sign in</Link></>}
    >
      <div className="flex flex-col gap-4">
        <AuthForm action={signUp} submitLabel="Create account">
          <Field label="Email" name="email" type="email" autoComplete="email" />
          <Field label="Password (min. 8 characters)" name="password" type="password" autoComplete="new-password" />
          <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" />
        </AuthForm>
        {isGoogleAuthEnabled() && (
          <form action={signInWithGoogle}>
            <button type="submit" className="btn-secondary w-full">
              Continue with Google
            </button>
          </form>
        )}
        <p className="text-xs text-muted">We send a verification email. You need to verify it before using the workspace.</p>
      </div>
    </AuthShell>
  );
}
