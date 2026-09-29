import Link from "next/link";
import { Alert } from "@/components/Alert";

export default async function WorkspaceHome({ searchParams }: PageProps<"/workspace">) {
  const { password } = await searchParams;
  return (
    <div className="flex flex-col gap-4">
      {password === "updated" && <Alert kind="success">Your password was updated.</Alert>}
      <h1 className="text-2xl font-semibold">What would you like to do?</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/workspace/solve" className="card p-6 hover:border-accent">
          <h2 className="font-semibold">Solve a Problem</h2>
          <p className="mt-1 text-sm text-muted">Enter or upload a problem, check what the image shows, and get a step-by-step solution.</p>
        </Link>
        <Link href="/workspace/eval" className="card p-6 hover:border-accent">
          <h2 className="font-semibold">Create or Review an Evaluation Task</h2>
          <p className="mt-1 text-sm text-muted">Polish a draft prompt, generate a golden solution and distractors, and review model responses.</p>
        </Link>
      </div>
    </div>
  );
}
