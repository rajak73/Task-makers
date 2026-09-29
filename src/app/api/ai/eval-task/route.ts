import { handleAiRequest } from "@/lib/ai/route-handler";
import { buildEvalTask } from "@/lib/ai/tasks";
import { EvalTaskRequest } from "@/lib/validation/requests";

export const maxDuration = 300;

export async function POST(request: Request) {
  return handleAiRequest(request, {
    action: "eval_task",
    schema: EvalTaskRequest,
    run: (input, image) => buildEvalTask(input, image),
  });
}
