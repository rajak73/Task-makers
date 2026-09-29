import { EvalWorkspace } from "@/components/workspace/EvalWorkspace";
import { connection } from "next/server";
import { isAnthropicConfigured } from "@/lib/env";

export const metadata = { title: "Evaluation Tasks · Task Studio" };

export default async function EvalPage() {
  await connection(); // read ANTHROPIC_API_KEY at request time, not build time
  return (
    <>
      <h1 className="sr-only">Create or Review an Evaluation Task</h1>
      <EvalWorkspace aiEnabled={isAnthropicConfigured()} />
    </>
  );
}
