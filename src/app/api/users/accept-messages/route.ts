import type { NextRequest } from "next/server";
import { messageAcceptanceSchema, messageSettingsSchema } from "@/schemas/user.schema";
import { getMessageSettings, updateMessageSettings } from "@/services/user.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateJson } from "@/utils/request-validator";

export async function GET(request: NextRequest) {
  try {
    guardApiRequest(request);
    return apiSuccess(messageSettingsSchema, await getMessageSettings());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    guardApiRequest(request);
    const changes = await validateJson(messageAcceptanceSchema, request);
    return apiSuccess(messageSettingsSchema, await updateMessageSettings(changes));
  } catch (error) {
    return handleApiError(error);
  }
}
