import { cookies } from "next/headers";
import { z } from "zod";
import { limitAuthRequest, limitVisitor } from "@/lib/rate-limit";
import { verifyOtpSchema } from "@/schemas/auth.schema";
import { registrationBrowser, registrationCookie, verifyRegistration } from "@/services/auth.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateJson } from "@/utils/request-validator";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    guardApiRequest(request);
    const input = await validateJson(verifyOtpSchema, request);
    await limitVisitor(request, "verify-otp", 20);
    await limitAuthRequest("verify-otp", input.email);
    const jar = await cookies();
    const browser = registrationBrowser(jar.get(registrationCookie.name)?.value);
    await verifyRegistration(input, browser);
    // Expiring a __Host- cookie must retain its Secure flag and root path.
    jar.set({ ...registrationCookie, value: "", maxAge: 0 });
    return apiSuccess(z.null(), null);
  } catch (error) {
    return handleApiError(error);
  }
}
