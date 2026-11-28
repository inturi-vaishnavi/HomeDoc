import type { RequestHandler } from "express";
import { env } from "../config/env";
import { ApiError } from "../utils/api-error";

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const allowedOrigin = new URL(env.FRONTEND_URL).origin;

export const csrfProtection: RequestHandler = (
  request,
  _response,
  next,
) => {
  if (!unsafeMethods.has(request.method)) {
    next();
    return;
  }

  if (request.get("origin") !== allowedOrigin) {
    next(
      new ApiError(
        403,
        "CSRF_ORIGIN_INVALID",
        "Request origin is not allowed",
      ),
    );
    return;
  }

  const mediaType = request
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();

  if (mediaType !== "application/json") {
    next(
      new ApiError(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Content-Type must be application/json",
      ),
    );
    return;
  }

  next();
};
