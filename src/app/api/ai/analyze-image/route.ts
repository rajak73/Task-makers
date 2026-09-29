import { handleAiRequest } from "@/lib/ai/route-handler";
import { analyzeImage } from "@/lib/ai/tasks";
import { AnalyzeImageRequest } from "@/lib/validation/requests";

export const maxDuration = 300;

export async function POST(request: Request) {
  return handleAiRequest(request, {
    action: "analyze_image",
    schema: AnalyzeImageRequest,
    run: (input, image) => analyzeImage(input, image!),
  });
}
