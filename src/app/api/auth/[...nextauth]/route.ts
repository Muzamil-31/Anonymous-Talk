import NextAuth from "next-auth";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthOptions } from "@/config/auth";
import { limitVisitor } from "@/lib/rate-limit";
import { ApiError } from "@/utils/api-error";
import { handleApiError } from "@/utils/error-handler";
import { guardApiRequest, readLimitedText, validateJson, validateQuery } from "@/utils/request-validator";

export const runtime = "nodejs";

type AuthContext = { params: Promise<{ nextauth: string[] }> };

const readActions = new Set(["providers", "csrf", "session", "signin", "signout", "error"]);
const writeActions = new Set(["callback/credentials", "signout", "session"]);
const querySchema = z.strictObject({
  callbackUrl: z.string().max(2048).optional(),
  error: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/).optional(),
  csrf: z.literal("true").optional(),
});
const authFields = z.strictObject({
  csrfToken: z.string().min(1).max(256),
  callbackUrl: z.string().max(2048).optional(),
  json: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
  redirect: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
});
const loginFields = authFields.extend({
  email: z.string(),
  password: z.string(),
});

// NextAuth v4 parses its own body. Pass it only bounded, validated input
// while retaining its cookie and double-submit CSRF verification.
async function boundedPost(request: NextRequest, login: boolean) {
  const schema = login ? loginFields : authFields;
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  let body: string;
  if (type === "application/x-www-form-urlencoded") {
    const fields = new URLSearchParams(await readLimitedText(request));
    validateQuery(schema, fields);
    body = fields.toString();
  } else if (type === "application/json") {
    body = JSON.stringify(await validateJson(schema, request));
  } else {
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE");
  }
  if (login) await limitVisitor(request, "login", 10);
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  headers.set("content-type", type);
  return new NextRequest(request.url, { method: "POST", headers, body });
}

async function handler(request: NextRequest, context: AuthContext): Promise<Response> {
  try {
    guardApiRequest(request, true);
    const { nextauth } = await context.params;
    const action = nextauth.join("/");
    const post = request.method === "POST";
    if (!(post ? writeActions : readActions).has(action) ||
        nextauth.some((part) => part.includes("/"))) throw new ApiError("NOT_FOUND");
    validateQuery(querySchema, request.nextUrl.searchParams);
    const input = post ? await boundedPost(request, action === "callback/credentials") : request;
    const auth = NextAuth(getAuthOptions());
    return await auth(input, context);
  } catch (error) {
    return handleApiError(error);
  }
}

export { handler as GET, handler as POST };
