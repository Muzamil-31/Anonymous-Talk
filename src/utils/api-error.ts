import { publicErrors, type ApiErrorCode } from "../constants/http";

export class ApiError extends Error {
  constructor(readonly code: ApiErrorCode) {
    super(publicErrors[code][1]);
    this.name = "ApiError";
  }

  get status() {
    return publicErrors[this.code][0];
  }
}

export class RequestValidationError extends ApiError {
  constructor() {
    super("INVALID_REQUEST");
    this.name = "RequestValidationError";
  }
}
