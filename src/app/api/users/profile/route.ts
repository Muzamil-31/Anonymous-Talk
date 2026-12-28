import type { NextRequest } from "next/server";
import { profileSchema } from "@/schemas/user.schema";
import { getOwnProfile } from "@/services/user.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest } from "@/utils/request-validator";

export async function GET(request: NextRequest) {
  try {
    guardApiRequest(request);
    return apiSuccess(profileSchema, await getOwnProfile());
  } catch (error) {
    return handleApiError(error);
  }
}
