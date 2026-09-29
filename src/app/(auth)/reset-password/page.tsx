import { updatePassword } from "../actions";
import { AuthForm, Field } from "../AuthForm";
import { AuthShell } from "../AuthShell";

export const metadata = { title: "Choose a new password · Math & Physics Task Studio" };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" subtitle="You opened this page from a password reset email.">
      <AuthForm action={updatePassword} submitLabel="Update password">
        <Field label="New password (min. 8 characters)" name="password" type="password" autoComplete="new-password" />
        <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" />
      </AuthForm>
    </AuthShell>
  );
}
