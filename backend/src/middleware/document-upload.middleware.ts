import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import type { NextFunction, RequestHandler } from "express";
import path from "node:path";
import multer from "multer";
import { storagePaths } from "../config/storage";
import { ApiError } from "../utils/api-error";

const maximumFileSize = 10 * 1024 * 1024;
const allowedMetadataFields = new Set(["title", "category", "documentDate"]);
const allowedMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

type StagedFileRemover = (stagedPath: string) => Promise<void>;

function hasErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

function createCleanupFailure(
  originalError: unknown,
  cleanupErrors: unknown[],
): AggregateError {
  return new AggregateError(
    cleanupErrors,
    "Failed to clean up staged files after an upload error.",
    { cause: originalError },
  );
}

export function createDocumentUploadMiddleware(
  stagingDirectory: string = storagePaths.staging,
  removeStagedFile: StagedFileRemover = unlink,
): RequestHandler {
  const stagedPathsByRequest = new WeakMap<object, Set<string>>();

  async function cleanupRequestFiles(request: object): Promise<unknown[]> {
    const stagedPaths = stagedPathsByRequest.get(request);
    stagedPathsByRequest.delete(request);
    if (!stagedPaths) {
      return [];
    }

    const cleanupErrors: unknown[] = [];
    await Promise.all(
      Array.from(stagedPaths, async (stagedPath) => {
        try {
          await removeStagedFile(stagedPath);
        } catch (error: unknown) {
          if (!hasErrorCode(error, "ENOENT")) {
            cleanupErrors.push(error);
          }
        }
      }),
    );
    return cleanupErrors;
  }

  function forwardAfterCleanup(
    request: object,
    originalError: unknown,
    next: NextFunction,
  ): void {
    void cleanupRequestFiles(request)
      .then(
        (cleanupErrors) => {
          next(
            cleanupErrors.length > 0
              ? createCleanupFailure(originalError, cleanupErrors)
              : originalError,
          );
        },
        (cleanupError: unknown) => {
          next(createCleanupFailure(originalError, [cleanupError]));
        },
      );
  }

  const parseUpload = multer({
    storage: multer.diskStorage({
      destination: (_request, _file, callback) => {
        callback(null, stagingDirectory);
      },
      filename: (request, _file, callback) => {
        const filename = randomUUID();
        const stagedPaths =
          stagedPathsByRequest.get(request) ?? new Set<string>();
        stagedPaths.add(path.join(stagingDirectory, filename));
        stagedPathsByRequest.set(request, stagedPaths);
        callback(null, filename);
      },
    }),
    limits: {
      fieldNameSize: 32,
      fieldSize: 1024,
      fields: 3,
      fileSize: maximumFileSize,
      files: 1,
      parts: 4,
      fieldNestingDepth: 0,
    },
    preservePath: false,
    fileFilter: (_request, file, callback) => {
      // Declared MIME is only an early filter; signature validation is separate.
      if (!allowedMimeTypes.has(file.mimetype.toLowerCase())) {
        callback(
          new ApiError(
            415,
            "UNSUPPORTED_FILE_TYPE",
            "Only PDF, JPEG, and PNG files are accepted",
          ),
        );
        return;
      }

      callback(null, true);
    },
  }).single("file");

  return (request, response, next) => {
    parseUpload(request, response, (error?: unknown) => {
      if (error) {
        forwardAfterCleanup(request, error, next);
        return;
      }

      const unexpectedField = Object.keys(request.body ?? {}).find(
        (field) => !allowedMetadataFields.has(field),
      );
      if (unexpectedField) {
        const apiError = new ApiError(
          400,
          "UNEXPECTED_MULTIPART_FIELD",
          "Only title, category, and documentDate fields are accepted",
        );
        forwardAfterCleanup(request, apiError, next);
        return;
      }

      if (!request.file) {
        forwardAfterCleanup(
          request,
          new ApiError(
            400,
            "DOCUMENT_FILE_REQUIRED",
            "A document file is required",
          ),
          next,
        );
        return;
      }

      stagedPathsByRequest.delete(request);
      next();
    });
  };
}

// Startup must await initializeStorage(); mount after CSRF and authentication checks.
// Multer errors pass through for centralized mapping during route integration.
export const documentUpload = createDocumentUploadMiddleware();
