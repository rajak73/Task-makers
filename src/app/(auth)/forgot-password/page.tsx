import Link from "next/link";
import { requestPasswordReset } from "../actions";
import { AuthForm, Field } from "../AuthForm";
import { AuthShell } from "../AuthShell";

export const metadata = { title: "Reset password · Math & Physics Task Studio" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password" subtitle={<>Remembered it? <Link href="/login" className="underline">Sign in</Link></>}>
      <AuthForm action={requestPasswordReset} submitLabel="Send reset link">
        <Field label="Email" name="email" type="email" autoComplete="email" />
      </AuthForm>
    </AuthShell>
  );
}
