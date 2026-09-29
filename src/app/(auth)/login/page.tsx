import Link from "next/link";
import { Alert } from "@/components/Alert";
import { isGoogleAuthEnabled } from "@/lib/env";
import { signIn, signInWithGoogle } from "../actions";
import { AuthForm, Field } from "../AuthForm";
import { AuthShell } from "../AuthShell";

export const metadata = { title: "Sign in · Math & Physics Task Studio" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { next = "", error, verified } = await searchParams;
  return (
    <AuthShell title="Sign in" subtitle={<>New here? <Link href="/signup" className="underline">Create an account</Link></>}>
      <div className="flex flex-col gap-4">
        {verified && <Alert kind="success">Email verified. You can sign in now.</Alert>}
        {error === "link" && <Alert kind="error">That link is invalid or has expired. Please try again.</Alert>}
        {error === "oauth" && <Alert kind="error">Google sign-in failed. Please try again.</Alert>}
        <AuthForm action={signIn} submitLabel="Sign in">
          <input type="hidden" name="next" value={next} />
          <Field label="Email" name="email" type="email" autoComplete="email" />
          <Field label="Password" name="password" type="password" autoComplete="current-password" />
          <Link href="/forgot-password" className="-mt-2 text-right text-xs underline">
            Forgot password?
          </Link>
        </AuthForm>
        {isGoogleAuthEnabled() && (
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <button type="submit" className="btn-secondary w-full">
              Continue with Google
            </button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
