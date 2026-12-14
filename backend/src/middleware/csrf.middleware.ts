import type { RequestHandler } from "express";
import { env } from "../config/env";
import { ApiError } from "../utils/api-error";

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const allowedOrigin = new URL(env.FRONTEND_URL).origin;
const boundaryParameter =
  /^\s*boundary\s*=\s*(?:"([^"]*)"|([^;\s]*))\s*$/i;
const validBoundaryCharacters = /^[0-9A-Za-z'()+_,./:=? -]+$/;

function isJsonContentType(contentType: string | undefined): boolean {
  return (
    contentType
      ?.split(";", 1)[0]
      ?.trim()
      .toLowerCase() === "application/json"
  );
}

function hasValidMultipartBoundary(
  contentType: string | undefined,
): boolean {
  if (!contentType) {
    return false;
  }

  const [mediaType, ...parameters] = contentType.split(";");
  if (mediaType?.trim().toLowerCase() !== "multipart/form-data") {
    return false;
  }

  const boundaryParameters = parameters.filter((parameter) =>
    /^\s*boundary\s*=/i.test(parameter),
  );
  if (boundaryParameters.length !== 1) {
    return false;
  }

  const [parameter] = boundaryParameters;
  if (!parameter) {
    return false;
  }

  const match = boundaryParameter.exec(parameter);
  const boundary = match?.[1] ?? match?.[2];

  return (
    boundary !== undefined &&
    boundary.length > 0 &&
    boundary.length <= 70 &&
    !boundary.endsWith(" ") &&
    validBoundaryCharacters.test(boundary)
  );
}

function createCsrfProtection(
  acceptsContentType: (contentType: string | undefined) => boolean,
  unsupportedMediaTypeMessage: string,
): RequestHandler {
  return (request, _response, next) => {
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

    if (!acceptsContentType(request.get("content-type"))) {
      next(
        new ApiError(
          415,
          "UNSUPPORTED_MEDIA_TYPE",
          unsupportedMediaTypeMessage,
        ),
      );
      return;
    }

    next();
  };
}

export const csrfProtection = createCsrfProtection(
  isJsonContentType,
  "Content-Type must be application/json",
);

export const documentUploadCsrfProtection = createCsrfProtection(
  hasValidMultipartBoundary,
  "Content-Type must be multipart/form-data with a valid boundary",
);
