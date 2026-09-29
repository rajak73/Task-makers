import { Alert } from "./Alert";

export function AiSetupNotice() {
  return (
    <Alert kind="warning" title="AI assistant not configured">
      <p>
        Set <code>ANTHROPIC_API_KEY</code> in <code>.env.local</code> on the server and restart the app to enable Claude. Until then you can
        still draft, edit, copy and download every section manually. No credits are used for manual work.
      </p>
    </Alert>
  );
}
