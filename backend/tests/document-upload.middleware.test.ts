import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { test } from "node:test";
import {
  createDocumentUploadMiddleware,
} from "../src/middleware/document-upload.middleware";
import { initializeStorage, resolveStoragePaths } from "../src/config/storage";
import { ApiError } from "../src/utils/api-error";

const maximumFileSize = 10 * 1024 * 1024;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const testErrorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (error instanceof ApiError) {
    response.status(error.statusCode).json({
      error: { message: error.message, code: error.code, details: [] },
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    response.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      error: { message: error.message, code: error.code, details: [] },
    });
    return;
  }

  if (error instanceof AggregateError) {
    const causeCode =
      error.cause instanceof ApiError
        ? error.cause.code
        : error.cause instanceof multer.MulterError
          ? error.cause.code
          : "UNKNOWN";
    response.status(500).json({
      error: {
        code: "UPLOAD_CLEANUP_FAILED",
        causeCode,
        cleanupErrors: error.errors.map((cleanupError: unknown) =>
          cleanupError instanceof Error ? cleanupError.message : "unknown",
        ),
      },
    });
    return;
  }

  next(error);
};

async function withUploadServer(
  run: (baseUrl: string, stagingDirectory: string) => Promise<void>,
  removeStagedFile?: (stagedPath: string) => Promise<void>,
): Promise<void> {
  const temporaryDirectory = mkdtempSync(
    path.join(os.tmpdir(), "homedoc-upload-test-"),
  );
  const paths = resolveStoragePaths(
    path.join(temporaryDirectory, "storage"),
  );
  let server: Server | undefined;

  try {
    await initializeStorage(paths.root);

    const app = express();
    app.post(
      "/upload",
      createDocumentUploadMiddleware(paths.staging, removeStagedFile),
      (_request, response) => {
        response.sendStatus(201);
      },
    );
    app.use(testErrorHandler);

    await new Promise<void>((resolve, reject) => {
      const listeningServer = app.listen(0);
      server = listeningServer;
      listeningServer.once("error", reject);
      listeningServer.once("listening", resolve);
    });

    const address = server?.address();
    assert.ok(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;
    await run(baseUrl, paths.staging);
  } finally {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

function createFileForm(
  mimeType: string,
  fieldName = "file",
  content = "signature validation is not part of this middleware",
): FormData {
  const form = new FormData();
  form.append("title", "Test document");
  form.append("category", "other");
  form.append("documentDate", "2026-12-14");
  form.append(
    fieldName,
    new Blob([content], { type: mimeType }),
    "../../untrusted-original-name.pdf",
  );
  return form;
}

async function postForm(baseUrl: string, form: FormData): Promise<Response> {
  return fetch(`${baseUrl}/upload`, {
    method: "POST",
    body: form,
  });
}

async function responseErrorCode(response: Response): Promise<string> {
  const body = (await response.json()) as { error: { code: string } };
  return body.error.code;
}

test("accepts only the allowed declared MIME types and uses UUID disk names", async () => {
  await withUploadServer(async (baseUrl, stagingDirectory) => {
    const mimeTypes = ["application/pdf", "image/jpeg", "image/png"];
    const storedNames: string[] = [];

    for (const mimeType of mimeTypes) {
      const response = await postForm(
        baseUrl,
        createFileForm(mimeType),
      );
      assert.equal(response.status, 201);

      const files = readdirSync(stagingDirectory);
      const newName = files.find((filename) => !storedNames.includes(filename));
      assert.ok(newName);
      assert.match(newName, uuidPattern);
      assert.notEqual(newName, "../../untrusted-original-name.pdf");
      storedNames.push(newName);
    }

    assert.equal(new Set(storedNames).size, mimeTypes.length);
  });
});

test("rejects unsupported declared MIME types without staging a file", async () => {
  await withUploadServer(async (baseUrl, stagingDirectory) => {
    const response = await postForm(
      baseUrl,
      createFileForm("text/plain"),
    );

    assert.equal(response.status, 415);
    assert.equal(await responseErrorCode(response), "UNSUPPORTED_FILE_TYPE");
    assert.deepEqual(readdirSync(stagingDirectory), []);
  });
});

test("requires exactly one file in the file field and cleans up parser failures", async () => {
  await withUploadServer(async (baseUrl, stagingDirectory) => {
    const wrongField = await postForm(
      baseUrl,
      createFileForm("application/pdf", "unexpected"),
    );
    assert.equal(wrongField.status, 400);
    assert.equal(await responseErrorCode(wrongField), "LIMIT_UNEXPECTED_FILE");
    assert.deepEqual(readdirSync(stagingDirectory), []);

    const multipleFiles = new FormData();
    multipleFiles.append(
      "file",
      new Blob(["first"], { type: "application/pdf" }),
      "first.pdf",
    );
    multipleFiles.append(
      "file",
      new Blob(["second"], { type: "application/pdf" }),
      "second.pdf",
    );
    const multipleResponse = await postForm(baseUrl, multipleFiles);
    assert.equal(multipleResponse.status, 400);
    assert.equal(
      await responseErrorCode(multipleResponse),
      "LIMIT_FILE_COUNT",
    );
    assert.deepEqual(readdirSync(stagingDirectory), []);
  });
});

test("rejects unknown metadata fields and removes the already-staged file", async () => {
  await withUploadServer(async (baseUrl, stagingDirectory) => {
    const form = new FormData();
    form.append(
      "file",
      new Blob(["file content"], { type: "application/pdf" }),
      "document.pdf",
    );
    form.append("unexpected", "not an allowed document field");

    const response = await postForm(baseUrl, form);

    assert.equal(response.status, 400);
    assert.equal(
      await responseErrorCode(response),
      "UNEXPECTED_MULTIPART_FIELD",
    );
    assert.deepEqual(readdirSync(stagingDirectory), []);
  });
});

test("cleans a valid staged file when a later field exceeds its value limit", async () => {
  await withUploadServer(async (baseUrl, stagingDirectory) => {
    const form = new FormData();
    form.append(
      "file",
      new Blob(["valid file content"], { type: "application/pdf" }),
      "document.pdf",
    );
    form.append("title", "x".repeat(1025));

    const response = await postForm(baseUrl, form);

    assert.equal(response.status, 400);
    assert.equal(await responseErrorCode(response), "LIMIT_FIELD_VALUE");
    assert.deepEqual(readdirSync(stagingDirectory), []);
  });
});

test("surfaces cleanup failures and preserves the original upload error as cause", async () => {
  const cleanupFailure = new Error("staged file cleanup failed");

  await withUploadServer(
    async (baseUrl, stagingDirectory) => {
      const form = new FormData();
      form.append(
        "file",
        new Blob(["file content"], { type: "application/pdf" }),
        "document.pdf",
      );
      form.append("unexpected", "not an allowed document field");

      const response = await postForm(baseUrl, form);
      assert.equal(response.status, 500);

      const body = (await response.json()) as {
        error: {
          causeCode: string;
          cleanupErrors: string[];
          code: string;
        };
      };
      assert.equal(body.error.code, "UPLOAD_CLEANUP_FAILED");
      assert.equal(body.error.causeCode, "UNEXPECTED_MULTIPART_FIELD");
      assert.deepEqual(body.error.cleanupErrors, [cleanupFailure.message]);
      assert.equal(readdirSync(stagingDirectory).length, 1);
    },
    async () => {
      throw cleanupFailure;
    },
  );
});

test("failed request cleanup does not remove another concurrent request's file", async () => {
  await withUploadServer(async (baseUrl, stagingDirectory) => {
    const invalidForm = new FormData();
    invalidForm.append(
      "file",
      new Blob(["failed request file"], { type: "application/pdf" }),
      "failed.pdf",
    );
    invalidForm.append("title", "x".repeat(1025));

    const validForm = new FormData();
    validForm.append(
      "file",
      new Blob(["successful request file"], { type: "application/pdf" }),
      "successful.pdf",
    );

    const [invalidResponse, validResponse] = await Promise.all([
      postForm(baseUrl, invalidForm),
      postForm(baseUrl, validForm),
    ]);

    assert.equal(invalidResponse.status, 400);
    assert.equal(await responseErrorCode(invalidResponse), "LIMIT_FIELD_VALUE");
    assert.equal(validResponse.status, 201);

    const stagedFiles = readdirSync(stagingDirectory);
    assert.equal(stagedFiles.length, 1);
    assert.match(stagedFiles[0], uuidPattern);
  });
});

test("enforces the file size and multipart field limits", async () => {
  await withUploadServer(async (baseUrl, stagingDirectory) => {
    const oversizedForm = new FormData();
    oversizedForm.append(
      "file",
      new Blob(["x".repeat(maximumFileSize + 1)], {
        type: "application/pdf",
      }),
      "large.pdf",
    );
    const oversizedResponse = await postForm(baseUrl, oversizedForm);
    assert.equal(oversizedResponse.status, 413);
    assert.equal(
      await responseErrorCode(oversizedResponse),
      "LIMIT_FILE_SIZE",
    );
    assert.deepEqual(readdirSync(stagingDirectory), []);

    const excessiveFields = new FormData();
    excessiveFields.append("one", "1");
    excessiveFields.append("two", "2");
    excessiveFields.append("three", "3");
    excessiveFields.append("four", "4");
    const fieldsResponse = await postForm(baseUrl, excessiveFields);
    assert.equal(fieldsResponse.status, 400);
    assert.equal(await responseErrorCode(fieldsResponse), "LIMIT_FIELD_COUNT");

    const excessiveValue = new FormData();
    excessiveValue.append("title", "x".repeat(1025));
    const valueResponse = await postForm(baseUrl, excessiveValue);
    assert.equal(valueResponse.status, 400);
    assert.equal(await responseErrorCode(valueResponse), "LIMIT_FIELD_VALUE");
    assert.deepEqual(readdirSync(stagingDirectory), []);
  });
});

test("rejects requests without a file", async () => {
  await withUploadServer(async (baseUrl, stagingDirectory) => {
    const response = await postForm(baseUrl, new FormData());

    assert.equal(response.status, 400);
    assert.equal(await responseErrorCode(response), "DOCUMENT_FILE_REQUIRED");
    assert.deepEqual(readdirSync(stagingDirectory), []);
  });
});
