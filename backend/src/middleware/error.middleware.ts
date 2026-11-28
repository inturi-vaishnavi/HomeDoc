import type { ErrorRequestHandler } from "express";
import { z } from "zod";
import { ApiError } from "../utils/api-error";

interface ErrorResponse {
  error: {
    message: string;
    code: string;
    details: ApiError["details"];
  };
}

function hasErrorType(error: unknown, type: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === type
  );
}

function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (error instanceof z.ZodError) {
    return new ApiError(
      400,
      "VALIDATION_ERROR",
      "Invalid request data",
      error.issues.map((issue) => ({
        field: issue.path.map(String).join("."),
        message: issue.message,
      })),
    );
  }

  if (hasErrorType(error, "entity.parse.failed")) {
    return new ApiError(400, "INVALID_JSON", "Request body contains invalid JSON");
  }

  if (hasErrorType(error, "entity.too.large")) {
    return new ApiError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
  }

  return new ApiError(
    500,
    "INTERNAL_SERVER_ERROR",
    "Internal server error",
  );
}

export const errorMiddleware: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const apiError = normalizeError(error);
  if (apiError.statusCode >= 500) {
    console.error("Unhandled API error", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
  }

  const body: ErrorResponse = {
    error: {
      message: apiError.message,
      code: apiError.code,
      details: apiError.details,
    },
  };

  response.status(apiError.statusCode).json(body);
};
