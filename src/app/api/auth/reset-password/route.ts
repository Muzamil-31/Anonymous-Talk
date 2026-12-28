import { limitVisitor } from "@/lib/rate-limit";
import { z } from "zod";
import { resetPasswordSchema } from "@/schemas/auth.schema";
import { resetPassword } from "@/services/password-reset.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateJson } from "@/utils/request-validator";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    guardApiRequest(request);
    const input = await validateJson(resetPasswordSchema, request);
    await limitVisitor(request, "reset-password", 6);
    await resetPassword(input);
    return apiSuccess(z.null(), null);
  } catch (error) {
    return handleApiError(error);
  }
}
