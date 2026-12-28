import type { NextRequest } from "next/server";
import { z } from "zod";
import { HTTP } from "@/constants/http";
import { enforceLimit, limitVisitor } from "@/lib/rate-limit";
import { sendMessageSchema } from "@/schemas/message.schema";
import { submitMessage } from "@/services/message.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateJson } from "@/utils/request-validator";

export async function POST(request: NextRequest) {
  try {
    guardApiRequest(request);
    const input = await validateJson(sendMessageSchema, request);
    await limitVisitor(request, "send", 8);
    await enforceLimit({ scope: "send-message", maximum: 60, seconds: 60 });
    await enforceLimit({ scope: "send-message", subject: input.username, maximum: 10, seconds: 60 });
    await submitMessage(input);
    return apiSuccess(z.null(), null, HTTP.CREATED);
  } catch (error) {
    return handleApiError(error);
  }
}
