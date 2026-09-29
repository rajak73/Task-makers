import { handleAiRequest } from "@/lib/ai/route-handler";
import { reviewResponses } from "@/lib/ai/tasks";
import { ReviewResponsesRequest } from "@/lib/validation/requests";

export const maxDuration = 300;

export async function POST(request: Request) {
  return handleAiRequest(request, {
    action: "review_responses",
    schema: ReviewResponsesRequest,
    run: (input, image) => reviewResponses(input, image),
  });
}
