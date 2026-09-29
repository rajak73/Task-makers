import Link from "next/link";
import { ACTION_COSTS, FREE_TIER_CREDITS } from "@/config/billing";
import { getSessionUser } from "@/lib/auth/session";

export default async function Home() {
  const user = await getSessionUser();
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-14 px-4 py-16">
      <section className="flex flex-col gap-5">
        <p className="text-sm font-medium text-accent">Math &amp; Physics Task Studio</p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Work through image-based physics and maths problems, and build evaluation tasks you can trust.
        </h1>
        <p className="max-w-2xl text-lg text-muted">
          Upload a diagram or graph, check what the AI read from it, then get a structured step-by-step solution. Or turn a rough draft into a
          polished evaluation task with a golden solution, distractors and quality notes.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={user ? "/workspace" : "/signup"} className="btn-primary px-5 py-2.5 text-base">
            Start a task
          </Link>
          {!user && (
            <Link href="/login" className="btn-secondary px-5 py-2.5 text-base">
              Sign in
            </Link>
          )}
        </div>
        <p className="text-sm text-muted">{FREE_TIER_CREDITS} free credits on sign-up. No card required.</p>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="font-semibold">Solve a problem</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Enter the problem and optionally upload an image.</li>
            <li>Review the labels, values, units, axes and arrows Claude observed. Correct anything it misread.</li>
            <li>Get equations, substitutions, units and a clearly marked final answer for every part.</li>
          </ol>
          <p className="mt-3 text-xs text-muted">
            {ACTION_COSTS.analyze_image} credit to read an image · {ACTION_COSTS.solve} credits per solution
          </p>
        </div>
        <div className="card p-6">
          <h2 className="font-semibold">Create or review an evaluation task</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Draft a prompt with subject, topic and answer format.</li>
            <li>Get a polished prompt, image description, golden solution, final answer, five distractors and quality notes.</li>
            <li>Paste model responses to get specific errors and a concise failure justification.</li>
          </ol>
          <p className="mt-3 text-xs text-muted">
            {ACTION_COSTS.eval_task} credits per task draft · {ACTION_COSTS.review_responses} credits per response review
          </p>
        </div>
      </section>

      <section className="grid gap-6 text-sm md:grid-cols-3">
        <div>
          <h3 className="font-semibold">Suggestions, not answers of record</h3>
          <p className="mt-1 text-muted">Every result is labelled as an AI suggestion, with an AI self-check of arithmetic, units, signs and assumptions.</p>
        </div>
        <div>
          <h3 className="font-semibold">Nothing stored</h3>
          <p className="mt-1 text-muted">Prompts and images are sent to Claude for the request and then discarded. Only account, credit and payment records are kept.</p>
        </div>
        <div>
          <h3 className="font-semibold">Pay only for success</h3>
          <p className="mt-1 text-muted">Credits are deducted only when a request completes. Failed requests are refunded automatically.</p>
        </div>
      </section>
    </div>
  );
}
