import assert from "node:assert/strict";
import { test } from "node:test";
import {
  documentCategories,
  documentMetadataSchema,
} from "../src/modules/documents/document.schemas";
import { validateDocumentFileSignature } from "../src/modules/documents/document-file-validation";
import { ApiError } from "../src/utils/api-error";

function assertApiError(
  action: () => unknown,
  statusCode: number,
  code: string,
): void {
  assert.throws(
    action,
    (error: unknown) =>
      error instanceof ApiError &&
      error.statusCode === statusCode &&
      error.code === code,
  );
}

test("accepts metadata for every supported document category and trims the title", () => {
  for (const category of documentCategories) {
    const result = documentMetadataSchema.safeParse({
      title: "  Clinic record  ",
      category,
    });

    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.title, "Clinic record");
      assert.equal(result.data.category, category);
    }
  }
});

test("rejects missing, blank, invalid and additional metadata", () => {
  const invalidMetadata = [
    { category: "other" },
    { title: "  ", category: "other" },
    { title: "Record", category: "unknown" },
    { title: "Record", category: "other", extra: "not allowed" },
    { title: "Record", category: "other", documentDate: "2026-2-03" },
  ];

  for (const metadata of invalidMetadata) {
    assert.equal(documentMetadataSchema.safeParse(metadata).success, false);
  }
});

test("accepts leap dates and rejects impossible or malformed calendar dates", () => {
  for (const documentDate of ["2024-02-29", "2000-02-29"]) {
    assert.equal(
      documentMetadataSchema.safeParse({
        title: "Record",
        category: "other",
        documentDate,
      }).success,
      true,
    );
  }

  for (const documentDate of [
    "2026-02-30",
    "2025-02-29",
    "1900-02-29",
    "2026-04-31",
  ]) {
    assert.equal(
      documentMetadataSchema.safeParse({
        title: "Record",
        category: "other",
        documentDate,
      }).success,
      false,
    );
  }
});

test("recognizes PDF, JPEG and PNG signatures when the declared MIME type matches", () => {
  const validFiles = [
    {
      contents: Buffer.from("%PDF-1.7\n"),
      mimeType: "application/pdf",
    },
    {
      contents: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      mimeType: "image/jpeg",
    },
    {
      contents: Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]),
      mimeType: "image/png",
    },
  ] as const;

  for (const { contents, mimeType } of validFiles) {
    assert.equal(validateDocumentFileSignature(contents, mimeType), mimeType);
  }
});

test("rejects partial PDF signatures as invalid document files", () => {
  assertApiError(
    () => validateDocumentFileSignature(Buffer.from("%PD"), "application/pdf"),
    400,
    "INVALID_DOCUMENT_FILE",
  );
});

test("rejects supported MIME types that do not match the file signature", () => {
  const mismatchedFiles = [
    {
      contents: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      mimeType: "image/png",
    },
    {
      contents: Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]),
      mimeType: "image/jpeg",
    },
    {
      contents: Buffer.from("%PDF-1.7\n"),
      mimeType: "image/png",
    },
  ];

  for (const { contents, mimeType } of mismatchedFiles) {
    assertApiError(
      () =>
        validateDocumentFileSignature(
          contents,
          mimeType,
        ),
      400,
      "DOCUMENT_MIME_TYPE_MISMATCH",
    );
  }
});

test("rejects unsupported declared MIME types", () => {
  assertApiError(
    () =>
      validateDocumentFileSignature(
        Buffer.from("%PDF-1.7\n"),
        "text/plain",
      ),
    415,
    "UNSUPPORTED_FILE_TYPE",
  );
});

test("rejects empty and malformed file contents with structured API errors", () => {
  const invalidFiles = [
    { contents: Buffer.alloc(0), code: "EMPTY_DOCUMENT_FILE" },
    {
      contents: Buffer.from("not a supported document"),
      code: "INVALID_DOCUMENT_FILE",
    },
  ];

  for (const { contents, code } of invalidFiles) {
    assertApiError(
      () => validateDocumentFileSignature(contents, "application/pdf"),
      400,
      code,
    );
  }
});
