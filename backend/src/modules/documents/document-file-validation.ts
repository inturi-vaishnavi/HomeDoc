import { ApiError } from "../../utils/api-error";

export const documentMimeTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export type DocumentMimeType = (typeof documentMimeTypes)[number];

const supportedMimeTypes: ReadonlySet<string> = new Set(documentMimeTypes);

const fileSignatures: ReadonlyArray<{
  mimeType: DocumentMimeType;
  signature: readonly number[];
}> = [
  { mimeType: "application/pdf", signature: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { mimeType: "image/jpeg", signature: [0xff, 0xd8, 0xff] },
  {
    mimeType: "image/png",
    signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
];

function startsWithSignature(
  contents: Uint8Array,
  signature: readonly number[],
): boolean {
  return (
    contents.byteLength >= signature.length &&
    signature.every((byte, index) => contents[index] === byte)
  );
}

/**
 * Checks file magic bytes only; this does not parse or prove document structure.
 */
export function validateDocumentFileSignature(
  contents: Uint8Array,
  declaredMimeType: string,
): DocumentMimeType {
  if (contents.byteLength === 0) {
    throw new ApiError(400, "EMPTY_DOCUMENT_FILE", "Document file is empty");
  }

  const normalizedDeclaredMimeType = declaredMimeType.trim().toLowerCase();
  if (!supportedMimeTypes.has(normalizedDeclaredMimeType)) {
    throw new ApiError(
      415,
      "UNSUPPORTED_FILE_TYPE",
      "Only PDF, JPEG, and PNG files are accepted",
    );
  }

  const detectedType = fileSignatures.find(({ signature }) =>
    startsWithSignature(contents, signature),
  )?.mimeType;

  if (!detectedType) {
    throw new ApiError(
      400,
      "INVALID_DOCUMENT_FILE",
      "Document file has an invalid or unsupported signature",
    );
  }

  if (normalizedDeclaredMimeType !== detectedType) {
    throw new ApiError(
      400,
      "DOCUMENT_MIME_TYPE_MISMATCH",
      "Declared MIME type does not match the document file signature",
    );
  }

  return detectedType;
}
