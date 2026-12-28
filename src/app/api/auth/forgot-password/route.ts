import { limitVisitor } from "@/lib/rate-limit";
import { z } from "zod";
import { HTTP } from "@/constants/http";
import { forgotPasswordSchema } from "@/schemas/auth.schema";
import { requestPasswordReset } from "@/services/password-reset.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateJson } from "@/utils/request-validator";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    guardApiRequest(request);
    const { email } = await validateJson(forgotPasswordSchema, request);
    await limitVisitor(request, "forgot-password", 6);
    await requestPasswordReset(email);
    return apiSuccess(z.null(), null, HTTP.ACCEPTED);
  } catch (error) {
    return handleApiError(error);
  }
}
