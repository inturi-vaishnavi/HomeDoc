import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  lstat,
  open,
  realpath,
  unlink,
} from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "../../utils/api-error";
import { storagePaths } from "../../config/storage";
import { validateDocumentFileSignature } from "./document-file-validation";
import type { DocumentMimeType } from "./document-file-validation";
import { documentMetadataSchema } from "./document.schemas";
import {
  createDocumentRecord,
  type DocumentDto,
  type NewDocumentRecord,
} from "./document.repository";
import type { StoragePaths } from "../../config/storage";

const maximumFileSize = 10 * 1024 * 1024;
const maximumFilenameAttempts = 3;
const signatureLength = 8;
const hashChunkSize = 64 * 1024;

const extensionsByMimeType: Record<DocumentMimeType, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface StagedDocumentFile {
  path: string;
  originalname: string;
  mimetype: string;
}

export interface DocumentUploadDependencies {
  storage?: StoragePaths;
  createRecord?: (record: NewDocumentRecord) => DocumentDto;
  generateId?: () => string;
  beforePromotion?: () => Promise<void>;
  removeFile?: (filePath: string) => Promise<void>;
}

interface InspectedFile {
  handle: FileHandle;
  fileSize: number;
  fileHash: string;
  mimeType: DocumentMimeType;
}

function isPathWithin(directory: string, candidate: string): boolean {
  const relativePath = path.relative(directory, candidate);
  return (
    relativePath !== "" &&
    relativePath !== ".." &&
    !relativePath.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relativePath)
  );
}

function hasErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

function toApiSafeFilename(originalFilename: string): string {
  const basename =
    originalFilename.replace(/\\/g, "/").split("/").pop()?.trim() ?? "";
  const safeFilename = basename.replace(/[\u0000-\u001f\u007f]/g, "");

  if (!safeFilename || Buffer.byteLength(safeFilename, "utf8") > 255) {
    throw new ApiError(
      400,
      "INVALID_ORIGINAL_FILENAME",
      "Document filename is invalid",
    );
  }

  return safeFilename;
}

async function resolvePrivateDirectories(
  storage: StoragePaths,
): Promise<{ root: string; staging: string }> {
  const [root, staging] = await Promise.all([
    realpath(storage.root),
    realpath(storage.staging),
  ]);

  if (!isPathWithin(root, staging)) {
    throw new ApiError(
      500,
      "DOCUMENT_STORAGE_UNAVAILABLE",
      "Document storage is unavailable",
    );
  }

  return { root, staging };
}

async function resolveDocumentsDirectory(
  configuredDocumentsDirectory: string,
  realStorageRoot: string,
): Promise<string> {
  const documents = await realpath(configuredDocumentsDirectory);
  if (!isPathWithin(realStorageRoot, documents)) {
    throw new ApiError(
      500,
      "DOCUMENT_STORAGE_UNAVAILABLE",
      "Document storage is unavailable",
    );
  }
  return documents;
}

async function resolveStagedFilePath(
  stagedPath: string,
  configuredStagingDirectory: string,
  realStagingDirectory: string,
): Promise<string> {
  const absoluteStagingDirectory = path.resolve(configuredStagingDirectory);
  const absoluteStagedPath = path.resolve(stagedPath);

  if (!isPathWithin(absoluteStagingDirectory, absoluteStagedPath)) {
    throw new ApiError(
      400,
      "INVALID_STAGED_DOCUMENT",
      "Staged document is invalid",
    );
  }

  const stagedFile = await lstat(absoluteStagedPath);
  if (stagedFile.isSymbolicLink() || !stagedFile.isFile()) {
    throw new ApiError(
      400,
      "INVALID_STAGED_DOCUMENT",
      "Staged document must be a regular file",
    );
  }

  const resolvedStagedPath = await realpath(absoluteStagedPath);
  if (!isPathWithin(realStagingDirectory, resolvedStagedPath)) {
    throw new ApiError(
      400,
      "INVALID_STAGED_DOCUMENT",
      "Staged document is invalid",
    );
  }

  return resolvedStagedPath;
}

async function inspectAndHashFile(
  stagedPath: string,
  declaredMimeType: string,
): Promise<InspectedFile> {
  const pathStats = await lstat(stagedPath);
  if (pathStats.isSymbolicLink() || !pathStats.isFile()) {
    throw new ApiError(
      400,
      "INVALID_STAGED_DOCUMENT",
      "Staged document must be a regular file",
    );
  }

  // Windows lacks O_NOFOLLOW, so also compare the opened handle's identity to lstat.
  const sourceOpenFlags =
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);
  const file = await open(stagedPath, sourceOpenFlags);
  try {
    const fileStats = await file.stat();
    if (
      !fileStats.isFile() ||
      fileStats.dev !== pathStats.dev ||
      fileStats.ino !== pathStats.ino
    ) {
      throw new ApiError(
        400,
        "INVALID_STAGED_DOCUMENT",
        "Staged document must be a regular file",
      );
    }

    if (fileStats.size > maximumFileSize) {
      throw new ApiError(
        413,
        "DOCUMENT_FILE_TOO_LARGE",
        "Document file exceeds the 10 MiB limit",
      );
    }

    const signaturePrefix = Buffer.alloc(signatureLength);
    const hash = createHash("sha256");
    const chunk = Buffer.allocUnsafe(hashChunkSize);
    let prefixBytes = 0;
    let totalBytes = 0;
    let detectedMimeType: DocumentMimeType | undefined;

    while (true) {
      const { bytesRead } = await file.read(
        chunk,
        0,
        chunk.byteLength,
        totalBytes,
      );
      if (bytesRead === 0) {
        break;
      }

      totalBytes += bytesRead;
      if (totalBytes > maximumFileSize) {
        throw new ApiError(
          413,
          "DOCUMENT_FILE_TOO_LARGE",
          "Document file exceeds the 10 MiB limit",
        );
      }

      if (prefixBytes < signatureLength) {
        const bytesToCopy = Math.min(
          signatureLength - prefixBytes,
          bytesRead,
        );
        chunk.copy(
          signaturePrefix,
          prefixBytes,
          0,
          bytesToCopy,
        );
        prefixBytes += bytesToCopy;
      }

      hash.update(chunk.subarray(0, bytesRead));

      if (prefixBytes === signatureLength && !detectedMimeType) {
        detectedMimeType = validateDocumentFileSignature(
          signaturePrefix,
          declaredMimeType,
        );
      }
    }

    if (totalBytes === 0) {
      detectedMimeType = validateDocumentFileSignature(
        Buffer.alloc(0),
        declaredMimeType,
      );
    } else if (!detectedMimeType) {
      detectedMimeType = validateDocumentFileSignature(
        signaturePrefix.subarray(0, prefixBytes),
        declaredMimeType,
      );
    }

    return {
      handle: file,
      fileSize: totalBytes,
      fileHash: hash.digest("hex"),
      mimeType: detectedMimeType,
    };
  } catch (error: unknown) {
    try {
      await file.close();
    } catch (closeError: unknown) {
      throw new AggregateError(
        [error, closeError],
        "Failed to inspect and close the staged document.",
        { cause: error },
      );
    }
    throw error;
  }
}

async function copyValidatedFile(
  source: FileHandle,
  destination: FileHandle,
  inspectedFile: InspectedFile,
): Promise<void> {
  const copyHash = createHash("sha256");
  const chunk = Buffer.allocUnsafe(hashChunkSize);
  let position = 0;

  while (position < inspectedFile.fileSize) {
    const requestedBytes = Math.min(
      chunk.byteLength,
      inspectedFile.fileSize - position,
    );
    const { bytesRead } = await source.read(
      chunk,
      0,
      requestedBytes,
      position,
    );

    if (bytesRead === 0) {
      throw new ApiError(
        400,
        "STAGED_DOCUMENT_CHANGED",
        "Staged document changed during upload",
      );
    }

    let writtenBytes = 0;
    while (writtenBytes < bytesRead) {
      const { bytesWritten } = await destination.write(
        chunk,
        writtenBytes,
        bytesRead - writtenBytes,
        position + writtenBytes,
      );
      if (bytesWritten === 0) {
        throw new Error("Document copy did not make progress.");
      }
      writtenBytes += bytesWritten;
    }

    copyHash.update(chunk.subarray(0, bytesRead));
    position += bytesRead;
  }

  const finalStats = await source.stat();
  if (
    finalStats.size !== inspectedFile.fileSize ||
    copyHash.digest("hex") !== inspectedFile.fileHash
  ) {
    throw new ApiError(
      400,
      "STAGED_DOCUMENT_CHANGED",
      "Staged document changed during upload",
    );
  }
}

async function closeHandles(
  handles: Array<FileHandle | undefined>,
): Promise<unknown[]> {
  const closeErrors: unknown[] = [];

  for (const handle of handles) {
    if (!handle) {
      continue;
    }

    try {
      await handle.close();
    } catch (error: unknown) {
      closeErrors.push(error);
    }
  }

  return closeErrors;
}

async function removeFileIfPresent(
  filePath: string,
  removeFile: (target: string) => Promise<void>,
): Promise<void> {
  try {
    await removeFile(filePath);
  } catch (error: unknown) {
    if (!hasErrorCode(error, "ENOENT")) {
      throw error;
    }
  }
}

async function collectCleanupErrors(
  filePaths: Array<string | undefined>,
  removeFile: (target: string) => Promise<void>,
): Promise<unknown[]> {
  const cleanupErrors: unknown[] = [];

  for (const filePath of new Set(filePaths)) {
    if (!filePath) {
      continue;
    }

    try {
      await removeFileIfPresent(filePath, removeFile);
    } catch (error: unknown) {
      cleanupErrors.push(error);
    }
  }

  return cleanupErrors;
}

function makeUploadFailure(
  originalError: unknown,
  cleanupErrors: unknown[],
): unknown {
  if (cleanupErrors.length === 0) {
    return originalError;
  }

  return new AggregateError(
    [originalError, ...cleanupErrors],
    "Document upload failed and cleanup was incomplete.",
    { cause: originalError },
  );
}

export async function uploadDocument(
  userId: string,
  stagedFile: StagedDocumentFile,
  rawMetadata: unknown,
  dependencies: DocumentUploadDependencies = {},
): Promise<DocumentDto> {
  const storage = dependencies.storage ?? storagePaths;
  const createRecord = dependencies.createRecord ?? createDocumentRecord;
  const generateId = dependencies.generateId ?? randomUUID;
  const beforePromotion = dependencies.beforePromotion;
  const removeFile = dependencies.removeFile ?? unlink;

  let stagedPath: string | undefined;
  let promotedPath: string | undefined;
  let sourceHandle: FileHandle | undefined;
  let destinationHandle: FileHandle | undefined;

  try {
    const directories = await resolvePrivateDirectories(storage);
    stagedPath = await resolveStagedFilePath(
      stagedFile.path,
      storage.staging,
      directories.staging,
    );
    const documentsDirectory = await resolveDocumentsDirectory(
      storage.documents,
      directories.root,
    );

    const metadata = documentMetadataSchema.parse(rawMetadata);
    const originalFilename = toApiSafeFilename(stagedFile.originalname);
    const inspectedFile = await inspectAndHashFile(
      stagedPath,
      stagedFile.mimetype,
    );
    sourceHandle = inspectedFile.handle;

    const documentId = generateId();
    if (!uuidPattern.test(documentId)) {
      throw new Error("Document identifier generation failed.");
    }

    let storageFilename: string | undefined;

    for (let attempt = 0; attempt < maximumFilenameAttempts; attempt += 1) {
      const storageId = generateId();
      if (!uuidPattern.test(storageId)) {
        throw new Error("Document storage identifier generation failed.");
      }

      const candidateFilename =
        `${storageId}${extensionsByMimeType[inspectedFile.mimeType]}`;
      const candidatePath = path.join(documentsDirectory, candidateFilename);

      if (!isPathWithin(documentsDirectory, candidatePath)) {
        throw new Error("Document storage path generation failed.");
      }

      try {
        destinationHandle = await open(candidatePath, "wx", 0o600);
      } catch (error: unknown) {
        if (hasErrorCode(error, "EEXIST")) {
          continue;
        }

        throw error;
      }

      promotedPath = candidatePath;
      await beforePromotion?.();
      await copyValidatedFile(
        sourceHandle,
        destinationHandle,
        inspectedFile,
      );
      await destinationHandle.close();
      destinationHandle = undefined;
      await sourceHandle.close();
      sourceHandle = undefined;
      storageFilename = candidateFilename;
      break;
    }

    if (!storageFilename || !promotedPath) {
      throw new ApiError(
        503,
        "DOCUMENT_STORAGE_BUSY",
        "Could not allocate document storage",
      );
    }

    await removeFileIfPresent(stagedPath, removeFile);
    stagedPath = undefined;

    const record: NewDocumentRecord = {
      id: documentId,
      userId,
      originalFilename,
      storageFilename,
      documentType: metadata.category,
      mimeType: inspectedFile.mimeType,
      fileSize: inspectedFile.fileSize,
      fileHash: inspectedFile.fileHash,
      title: metadata.title,
      documentDate: metadata.documentDate ?? null,
    };

    const document = createRecord(record);
    promotedPath = undefined;
    return document;
  } catch (error: unknown) {
    const closeErrors = await closeHandles([destinationHandle, sourceHandle]);
    const cleanupErrors = await collectCleanupErrors(
      [promotedPath, stagedPath],
      removeFile,
    );
    throw makeUploadFailure(error, [...closeErrors, ...cleanupErrors]);
  }
}
