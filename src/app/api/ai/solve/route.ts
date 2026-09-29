import { handleAiRequest } from "@/lib/ai/route-handler";
import { solveProblem } from "@/lib/ai/tasks";
import { SolveRequest } from "@/lib/validation/requests";

export const maxDuration = 300;

export async function POST(request: Request) {
  return handleAiRequest(request, {
    action: "solve",
    schema: SolveRequest,
    run: (input, image) => solveProblem(input, image),
  });
}
