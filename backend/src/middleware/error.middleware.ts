import type { ErrorRequestHandler } from "express";
import { env } from "../config/env";

interface ErrorResponse {
  error: {
    message: string;
    stack?: string;
  };
}

function getStatusCode(error: unknown): number {
  if (typeof error !== "object" || error === null) {
    return 500;
  }

  const candidate = error as { status?: unknown; statusCode?: unknown };
  const status = candidate.status ?? candidate.statusCode;

  return typeof status === "number" &&
    Number.isInteger(status) &&
    status >= 400 &&
    status <= 599
    ? status
    : 500;
}

export const errorMiddleware: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
) => {
  const statusCode = getStatusCode(error);
  const message =
    statusCode === 500 && env.NODE_ENV === "production"
      ? "Internal server error"
      : error instanceof Error
        ? error.message
        : "An unexpected error occurred";
  const body: ErrorResponse = { error: { message } };

  if (env.NODE_ENV !== "production" && error instanceof Error && error.stack) {
    body.error.stack = error.stack;
  }

  response.status(statusCode).json(body);
};
