import type { NextRequest } from "next/server";
import { z } from "zod";
import { markReadSchema, messageParamsSchema } from "@/schemas/message.schema";
import { deleteMessage, markMessageRead } from "@/services/message.service";
import { ApiError } from "@/utils/api-error";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, readLimitedText, validateJson, validateRequest } from "@/utils/request-validator";

type MessageContext = { params: Promise<{ messageId: string }> };

export async function PATCH(request: NextRequest, context: MessageContext) {
  try {
    guardApiRequest(request);
    const { messageId } = validateRequest(messageParamsSchema, await context.params);
    await validateJson(markReadSchema, request);
    await markMessageRead(messageId);
    return apiSuccess(z.null(), null);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, context: MessageContext) {
  try {
    guardApiRequest(request);
    const { messageId } = validateRequest(messageParamsSchema, await context.params);
    if (request.body) {
      const body = await readLimitedText(request, { preserveBOM: true });
      if (body.length > 0) throw new ApiError("INVALID_REQUEST");
    }
    await deleteMessage(messageId);
    return apiSuccess(z.null(), null);
  } catch (error) {
    return handleApiError(error);
  }
}
