import { cookies } from "next/headers";
import { z } from "zod";
import { HTTP } from "@/constants/http";
import { limitAuthRequest, limitVisitor } from "@/lib/rate-limit";
import { resendOtpSchema } from "@/schemas/auth.schema";
import { registrationBrowser, registrationCookie, resendVerification } from "@/services/auth.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateJson } from "@/utils/request-validator";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    guardApiRequest(request);
    const { email } = await validateJson(resendOtpSchema, request);
    await limitVisitor(request, "resend-otp", 6);
    await limitAuthRequest("resend-otp", email);
    const jar = await cookies();
    const browser = registrationBrowser(jar.get(registrationCookie.name)?.value);
    await resendVerification(email, browser);
    jar.set({ ...registrationCookie, value: browser });
    return apiSuccess(z.null(), null, HTTP.ACCEPTED);
  } catch (error) {
    return handleApiError(error);
  }
}
