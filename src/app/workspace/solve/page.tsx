import { SolveWorkspace } from "@/components/workspace/SolveWorkspace";
import { connection } from "next/server";
import { isAnthropicConfigured } from "@/lib/env";

export const metadata = { title: "Solve a Problem · Task Studio" };

export default async function SolvePage() {
  await connection(); // read ANTHROPIC_API_KEY at request time, not build time
  return (
    <>
      <h1 className="sr-only">Solve a Problem</h1>
      <SolveWorkspace aiEnabled={isAnthropicConfigured()} />
    </>
  );
}
