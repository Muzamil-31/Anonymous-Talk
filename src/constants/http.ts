export const HTTP = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  UNPROCESSABLE_CONTENT: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

export const MAX_JSON_BYTES = 16 * 1024;

// Only these server-defined messages can appear in error responses.
export const publicErrors = {
  INVALID_JSON: [HTTP.BAD_REQUEST, "Send a valid JSON body."],
  INVALID_REQUEST: [HTTP.UNPROCESSABLE_CONTENT, "Check the submitted fields."],
  INVALID_VERIFICATION: [HTTP.UNPROCESSABLE_CONTENT, "We couldn't verify this code. Use the latest code in the browser where you signed up, or request a new one."],
  INVALID_RESET: [HTTP.UNPROCESSABLE_CONTENT, "This reset link is invalid or expired. Request a new password reset link."],
  PAYLOAD_TOO_LARGE: [HTTP.PAYLOAD_TOO_LARGE, "Request body is too large."],
  UNSUPPORTED_MEDIA_TYPE: [HTTP.UNSUPPORTED_MEDIA_TYPE, "Use application/json."],
  UNAUTHORIZED: [HTTP.UNAUTHORIZED, "Authentication required."],
  FORBIDDEN: [HTTP.FORBIDDEN, "Access denied."],
  NOT_FOUND: [HTTP.NOT_FOUND, "Resource not found."],
  CONFLICT: [HTTP.CONFLICT, "The request conflicts with existing data."],
  RATE_LIMITED: [HTTP.TOO_MANY_REQUESTS, "Too many requests. Try again later."],
  UNAVAILABLE: [HTTP.SERVICE_UNAVAILABLE, "Service temporarily unavailable. Please try again later."],
  INTERNAL_ERROR: [HTTP.INTERNAL_SERVER_ERROR, "Unable to complete the request."],
} as const;

export type ApiErrorCode = keyof typeof publicErrors;
