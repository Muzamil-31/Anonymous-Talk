import { cookies } from "next/headers";
import { z } from "zod";
import { HTTP } from "@/constants/http";
import { limitAuthRequest, limitVisitor } from "@/lib/rate-limit";
import { signUpSchema } from "@/schemas/auth.schema";
import { registerUser, registrationBrowser, registrationCookie } from "@/services/auth.service";
import { apiSuccess } from "@/utils/api-response";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, validateJson } from "@/utils/request-validator";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    guardApiRequest(request);
    const input = await validateJson(signUpSchema, request);
    await limitVisitor(request, "sign-up", 6);
    await limitAuthRequest("sign-up", input.email);
    const jar = await cookies();
    const browser = registrationBrowser(jar.get(registrationCookie.name)?.value);
    await registerUser(input, browser);
    jar.set({ ...registrationCookie, value: browser });
    return apiSuccess(z.null(), null, HTTP.ACCEPTED);
  } catch (error) {
    return handleApiError(error);
  }
}
