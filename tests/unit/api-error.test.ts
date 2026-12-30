import { expect, it } from "vitest";
import { z } from "zod";
import { ApiClientError, responseError, validated } from "@/lib/client/api-error";
import { publicErrors, type ApiErrorCode } from "@/constants/http";

const failure = { success: false, message: "private server detail", code: "UNAUTHORIZED" };

it.each(Object.keys(publicErrors) as ApiErrorCode[])("uses the local message for %s", code => {
  const [status, message] = publicErrors[code];
  const error = responseError(status, { ...failure, code });
  expect(error).toBeInstanceOf(ApiClientError);
  expect(error).toMatchObject({ name: "ApiClientError", status, code, message });
  expect(error.cause).toBeUndefined();
  expect(JSON.stringify(error)).not.toContain(failure.message);
});

it.each([
  { ...failure, code: "UNKNOWN" },
  { ...failure, code: "constructor" },
  { ...failure, code: "__proto__" },
  { ...failure, code: "FORBIDDEN" },
  { ...failure, success: true },
  { ...failure, extra: "private" },
  null,
])("rejects malformed, inherited and mismatched codes %#", body => {
  expect(responseError(401, body)).toMatchObject({
    status: 401, code: "INVALID_RESPONSE", message: "The server returned an unexpected response.",
  });
});

it("returns normalized inputs and discards private Zod issues", () => {
  expect(validated(z.string().trim(), " reader ")).toBe("reader");
  const schema = z.string().refine(() => false, "private validation detail");
  expect(() => validated(schema, "private input")).toThrowError(
    expect.objectContaining({ status: 0, code: "INVALID_REQUEST", message: publicErrors.INVALID_REQUEST[1] }),
  );
});
