import { visitorBucket } from "@/lib/rate-limit";
import type { NextRequest } from "next/server";
import { suggestionRequestSchema, suggestionResponseSchema } from "@/schemas/ai.schema";
import { suggestQuestions } from "@/services/ai.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateJson } from "@/utils/request-validator";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    guardApiRequest(request);
    if (request.body) await validateJson(suggestionRequestSchema, request);
    const result = await suggestQuestions(visitorBucket(request));
    return apiSuccess(suggestionResponseSchema, result);
  } catch (error) {
    return handleApiError(error);
  }
}
