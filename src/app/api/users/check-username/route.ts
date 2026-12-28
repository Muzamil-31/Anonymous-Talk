import type { NextRequest } from "next/server";
import { enforceLimit, limitVisitor } from "@/lib/rate-limit";
import { availabilitySchema, usernameQuerySchema } from "@/schemas/user.schema";
import { isUsernameAvailable } from "@/services/user.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateQuery } from "@/utils/request-validator";

export async function GET(request: NextRequest) {
  try {
    guardApiRequest(request, true);
    const { username } = validateQuery(usernameQuerySchema, request.nextUrl.searchParams);
    await limitVisitor(request, "check-username", 30);
    await enforceLimit({ scope: "username-check", maximum: 120, seconds: 60 });
    await enforceLimit({ scope: "username-check", subject: username, maximum: 10, seconds: 60 });
    return apiSuccess(availabilitySchema, { available: await isUsernameAvailable(username) });
  } catch (error) {
    return handleApiError(error);
  }
}
