import type { NextRequest } from "next/server";
import { inboxSchema, messageQuerySchema } from "@/schemas/message.schema";
import { getInbox } from "@/services/message.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateQuery } from "@/utils/request-validator";

export async function GET(request: NextRequest) {
  try {
    guardApiRequest(request, true);
    const query = validateQuery(messageQuerySchema, request.nextUrl.searchParams);
    return apiSuccess(inboxSchema, await getInbox(query));
  } catch (error) {
    return handleApiError(error);
  }
}
