import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import {
  lstat,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import type Database from "better-sqlite3";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { initializeStorage, resolveStoragePaths } from "../src/config/storage";
import type { StoragePaths } from "../src/config/storage";
import { ApiError } from "../src/utils/api-error";
import type {
  DocumentUploadDependencies,
  StagedDocumentFile,
} from "../src/modules/documents/document.service";

const maximumFileSize = 10 * 1024 * 1024;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const validPdf = Buffer.from("%PDF-1.7\nsample document content");
const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const validPng = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
]);

interface DocumentRow {
  id: string;
  user_id: string;
  original_filename: string;
  storage_filename: string;
  document_type: string;
  mime_type: string;
  file_size: number;
  file_hash: string;
  title: string;
  document_date: string | null;
  processing_status: string;
  deleted_at: string | null;
}

let database: Database.Database;
let temporaryRoot: string;
let originalDatabasePath: string | undefined;
let uploadDocument: typeof import("../src/modules/documents/document.service").uploadDocument;

before(async () => {
  temporaryRoot = await mkdtemp(
    path.join(os.tmpdir(), "homedoc-document-service-test-"),
  );
  originalDatabasePath = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = path.join(temporaryRoot, "test.sqlite");

  const connection = require("../src/database/connection") as {
    database: Database.Database;
  };
  database = connection.database;

  const migrationModule = require("../src/database/migrate") as {
    runMigrations: () => void;
  };
  migrationModule.runMigrations();

  const serviceModule = require("../src/modules/documents/document.service") as {
    uploadDocument: typeof uploadDocument;
  };
  uploadDocument = serviceModule.uploadDocument;
});

after(async () => {
  if (database?.open) {
    database.close();
  }

  if (originalDatabasePath === undefined) {
    delete process.env.DATABASE_PATH;
  } else {
    process.env.DATABASE_PATH = originalDatabasePath;
  }

  if (temporaryRoot) {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});

async function createStorage(label = randomUUID()): Promise<StoragePaths> {
  const storage = resolveStoragePaths(path.join(temporaryRoot, label));
  await initializeStorage(storage.root);
  return storage;
}

function createUser(): string {
  const userId = randomUUID();
  database
    .prepare(
      `INSERT INTO users (id, full_name, email, password_hash)
       VALUES (?, ?, ?, ?)`,
    )
    .run(userId, "Test User", `${userId}@example.test`, "test-hash");
  return userId;
}

async function createStagedFile(
  storage: StoragePaths,
  contents: Uint8Array,
  originalname = "record.pdf",
  mimetype = "application/pdf",
): Promise<StagedDocumentFile> {
  const stagedPath = path.join(storage.staging, randomUUID());
  await writeFile(stagedPath, contents);
  return { path: stagedPath, originalname, mimetype };
}

function metadata(overrides: Record<string, unknown> = {}) {
  return {
    title: "  Clinic record  ",
    category: "prescription",
    documentDate: "2024-02-29",
    ...overrides,
  };
}

function getDocument(id: string): DocumentRow | undefined {
  return database
    .prepare<[string], DocumentRow>(
      `SELECT id, user_id, original_filename, storage_filename,
              document_type, mime_type, file_size, file_hash, title,
              document_date, processing_status, deleted_at
       FROM medical_documents WHERE id = ?`,
    )
    .get(id);
}

function countDocuments(userId: string): number {
  const row = database
    .prepare<[string], { count: number }>(
      "SELECT COUNT(*) AS count FROM medical_documents WHERE user_id = ?",
    )
    .get(userId);
  return row?.count ?? 0;
}

function isApiError(statusCode: number, code: string) {
  return (error: unknown): boolean =>
    error instanceof ApiError &&
    error.statusCode === statusCode &&
    error.code === code;
}

test("uploads files, persists mapped values, and returns a safe DTO", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const fixtures = [
    {
      contents: validPdf,
      mimeType: "application/pdf",
      extension: ".pdf",
      category: "prescription",
      documentDate: "2024-02-29",
      originalname: "..\\..\\patient\\record.pdf",
    },
    {
      contents: validJpeg,
      mimeType: "image/jpeg",
      extension: ".jpg",
      category: "blood_report",
      documentDate: undefined,
      originalname: "blood.jpg",
    },
    {
      contents: validPng,
      mimeType: "image/png",
      extension: ".png",
      category: "scan_report",
      documentDate: "2026-12-14",
      originalname: "scan.png",
    },
  ] as const;

  for (const fixture of fixtures) {
    const stagedFile = await createStagedFile(
      storage,
      fixture.contents,
      fixture.originalname,
      fixture.mimeType,
    );
    const result = await uploadDocument(
      userId,
      stagedFile,
      metadata({
        title: "  Uploaded record  ",
        category: fixture.category,
        documentDate: fixture.documentDate,
      }),
      { storage },
    );
    const row = getDocument(result.id);

    assert.ok(row);
    assert.equal(row.user_id, userId);
    assert.equal(row.title, "Uploaded record");
    assert.equal(row.document_type, fixture.category);
    assert.equal(row.document_date, fixture.documentDate ?? null);
    assert.equal(row.original_filename, path.basename(fixture.originalname));
    assert.equal(row.mime_type, fixture.mimeType);
    assert.equal(row.file_size, fixture.contents.byteLength);
    assert.equal(
      row.file_hash,
      createHash("sha256").update(fixture.contents).digest("hex"),
    );
    assert.equal(row.processing_status, "uploaded");
    assert.equal(row.deleted_at, null);
    assert.match(row.storage_filename, new RegExp(`^${uuidPattern.source.slice(1, -1)}\\${fixture.extension}$`));
    assert.deepEqual(await readdir(storage.staging), []);
    assert.deepEqual(
      await readFile(path.join(storage.documents, row.storage_filename)),
      fixture.contents,
    );

    const resultJson = JSON.stringify(result);
    assert.ok(!resultJson.includes(storage.root));
    assert.ok(!resultJson.includes(row.storage_filename));
    assert.equal("storageFilename" in result, false);
    assert.equal("path" in result, false);
    assert.equal("userId" in result, false);
  }
});

test("rejects invalid metadata and signatures and removes staged files", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const invalidCases = [
    {
      contents: validPdf,
      fileMimeType: "application/pdf",
      requestMetadata: metadata({ title: " " }),
    },
    {
      contents: validPdf,
      fileMimeType: "application/pdf",
      requestMetadata: metadata({ user_id: randomUUID() }),
    },
    {
      contents: Buffer.from("not a document"),
      fileMimeType: "application/pdf",
      requestMetadata: metadata(),
    },
  ];

  for (const invalidCase of invalidCases) {
    const stagedFile = await createStagedFile(
      storage,
      invalidCase.contents,
      "invalid.pdf",
      invalidCase.fileMimeType,
    );

    await assert.rejects(
      uploadDocument(userId, stagedFile, invalidCase.requestMetadata, {
        storage,
      }),
    );
    assert.deepEqual(await readdir(storage.staging), []);
    assert.deepEqual(await readdir(storage.documents), []);
  }

  assert.equal(countDocuments(userId), 0);
});

test("rejects empty and oversized files using actual staged-file sizes", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const invalidFiles = [
    {
      contents: Buffer.alloc(0),
      statusCode: 400,
      code: "EMPTY_DOCUMENT_FILE",
    },
    {
      contents: Buffer.concat([
        Buffer.from("%PDF-1.7\n"),
        Buffer.alloc(maximumFileSize + 1),
      ]),
      statusCode: 413,
      code: "DOCUMENT_FILE_TOO_LARGE",
    },
  ];

  for (const invalidFile of invalidFiles) {
    const stagedFile = await createStagedFile(
      storage,
      invalidFile.contents,
    );
    await assert.rejects(
      uploadDocument(userId, stagedFile, metadata(), { storage }),
      isApiError(invalidFile.statusCode, invalidFile.code),
    );
    assert.deepEqual(await readdir(storage.staging), []);
    assert.deepEqual(await readdir(storage.documents), []);
  }

  assert.equal(countDocuments(userId), 0);
});

test("cleans partial destinations and the staged file when promotion fails", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const stagedFile = await createStagedFile(storage, validPdf);
  const promotionFailure = new Error("simulated promotion failure");
  const partialDestinationPath = path.join(
    storage.documents,
    "66666666-6666-4666-8666-666666666666.pdf",
  );

  await assert.rejects(
    uploadDocument(userId, stagedFile, metadata(), {
      storage,
      generateId: () => "66666666-6666-4666-8666-666666666666",
      beforePromotion: async () => {
        await writeFile(partialDestinationPath, "partial destination");
        throw promotionFailure;
      },
    }),
    (error: unknown) => error === promotionFailure,
  );

  assert.deepEqual(await readdir(storage.staging), []);
  assert.deepEqual(await readdir(storage.documents), []);
  assert.equal(countDocuments(userId), 0);
});

test("promotes the validated handle contents if the staged pathname is replaced", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const stagedFile = await createStagedFile(storage, validPdf);
  const originalStagedPath = stagedFile.path;
  const renamedOriginalPath = `${originalStagedPath}.validated`;
  const replacementContents = Buffer.from("%PDF-1.7\nreplacement file");

  try {
    const result = await uploadDocument(
      userId,
      stagedFile,
      metadata(),
      {
        storage,
        beforePromotion: async () => {
          await rename(originalStagedPath, renamedOriginalPath);
          await writeFile(originalStagedPath, replacementContents);
        },
      },
    );
    const row = getDocument(result.id);

    assert.ok(row);
    assert.deepEqual(
      await readFile(path.join(storage.documents, row.storage_filename)),
      validPdf,
    );
    assert.equal(
      row.file_hash,
      createHash("sha256").update(validPdf).digest("hex"),
    );
    assert.deepEqual(await readFile(renamedOriginalPath), validPdf);
  } finally {
    await rm(renamedOriginalPath, { force: true });
  }

  assert.deepEqual(await readdir(storage.staging), []);
});

test("compensates a promoted file when database insertion fails", async () => {
  const storage = await createStorage();
  const stagedFile = await createStagedFile(storage, validPdf);

  await assert.rejects(
    uploadDocument(randomUUID(), stagedFile, metadata(), { storage }),
  );

  assert.deepEqual(await readdir(storage.staging), []);
  assert.deepEqual(await readdir(storage.documents), []);
});

test("preserves database and cleanup failures when compensation fails", async () => {
  const storage = await createStorage();
  const stagedFile = await createStagedFile(storage, validPdf);
  const cleanupFailure = new Error("simulated permanent-file cleanup failure");

  await assert.rejects(
    uploadDocument(randomUUID(), stagedFile, metadata(), {
      storage,
      removeFile: async (filePath) => {
        if (path.dirname(filePath) === storage.documents) {
          throw cleanupFailure;
        }
        await unlink(filePath);
      },
    }),
    (error: unknown) => {
      assert.ok(error instanceof AggregateError);
      assert.ok(error.cause instanceof Error);
      assert.ok(error.errors.includes(cleanupFailure));
      assert.ok(!error.message.includes(storage.root));
      return true;
    },
  );

  assert.deepEqual(await readdir(storage.staging), []);
  assert.equal((await readdir(storage.documents)).length, 1);
});

test("retries destination collisions without overwriting existing files", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const stagedFile = await createStagedFile(storage, validPdf);
  const documentId = "11111111-1111-4111-8111-111111111111";
  const collisionId = "22222222-2222-4222-8222-222222222222";
  const availableId = "33333333-3333-4333-8333-333333333333";
  const collisionFilename = `${collisionId}.pdf`;
  const collisionPath = path.join(storage.documents, collisionFilename);
  await writeFile(collisionPath, "existing file", { flag: "wx" });
  const generatedIds = [documentId, collisionId, availableId];
  const dependencies: DocumentUploadDependencies = {
    storage,
    generateId: () => {
      const generatedId = generatedIds.shift();
      assert.ok(generatedId);
      return generatedId;
    },
  };

  const result = await uploadDocument(userId, stagedFile, metadata(), dependencies);
  const row = getDocument(result.id);

  assert.ok(row);
  assert.equal(result.id, documentId);
  assert.equal(row.storage_filename, `${availableId}.pdf`);
  assert.equal(await readFile(collisionPath, "utf8"), "existing file");
  assert.deepEqual(await readdir(storage.staging), []);
  assert.equal(countDocuments(userId), 1);
});

test("stops after bounded storage filename collisions without overwriting", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const stagedFile = await createStagedFile(storage, validPdf);
  const documentId = "44444444-4444-4444-8444-444444444444";
  const collisionId = "55555555-5555-4555-8555-555555555555";
  const collisionPath = path.join(storage.documents, `${collisionId}.pdf`);
  await writeFile(collisionPath, "existing file", { flag: "wx" });
  const generatedIds = [documentId, collisionId, collisionId, collisionId];

  await assert.rejects(
    uploadDocument(userId, stagedFile, metadata(), {
      storage,
      generateId: () => {
        const generatedId = generatedIds.shift();
        assert.ok(generatedId);
        return generatedId;
      },
    }),
    isApiError(503, "DOCUMENT_STORAGE_BUSY"),
  );

  assert.equal(await readFile(collisionPath, "utf8"), "existing file");
  assert.deepEqual(await readdir(storage.staging), []);
  assert.equal(countDocuments(userId), 0);
});

test("uploads concurrent documents without filename collisions", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const stagedFiles = await Promise.all([
    createStagedFile(storage, validPdf, "first.pdf"),
    createStagedFile(storage, validJpeg, "second.jpg", "image/jpeg"),
  ]);

  const results = await Promise.all(
    stagedFiles.map((stagedFile) =>
      uploadDocument(userId, stagedFile, metadata(), { storage }),
    ),
  );
  const rows = results.map((result) => getDocument(result.id));

  assert.ok(rows.every((row) => row !== undefined));
  assert.equal(new Set(rows.map((row) => row?.storage_filename)).size, 2);
  assert.equal(countDocuments(userId), 2);
  assert.deepEqual(await readdir(storage.staging), []);
  assert.equal((await readdir(storage.documents)).length, 2);
});

test("rejects staged paths outside the staging directory without deleting them", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const outsidePath = path.join(storage.root, "outside.pdf");
  await writeFile(outsidePath, validPdf);
  const stagedFile = {
    path: path.join(storage.staging, "..", "outside.pdf"),
    originalname: "outside.pdf",
    mimetype: "application/pdf",
  };

  await assert.rejects(
    uploadDocument(userId, stagedFile, metadata(), { storage }),
    isApiError(400, "INVALID_STAGED_DOCUMENT"),
  );

  assert.deepEqual(await readFile(outsidePath), validPdf);
  assert.equal(countDocuments(userId), 0);
});

test("rejects symlinks and preserves their external targets", async (context) => {
  const userId = createUser();
  const storage = await createStorage();
  const outsidePath = path.join(storage.root, "symlink-target.pdf");
  const linkPath = path.join(storage.staging, "linked.pdf");
  await writeFile(outsidePath, validPdf);

  try {
    await symlink(outsidePath, linkPath, "file");
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      ["EPERM", "EACCES", "ENOTSUP"].includes(String(error.code))
    ) {
      context.skip("File symlinks are unavailable in this environment.");
      return;
    }
    throw error;
  }

  const stagedFile = {
    path: linkPath,
    originalname: "linked.pdf",
    mimetype: "application/pdf",
  };

  await assert.rejects(
    uploadDocument(userId, stagedFile, metadata(), { storage }),
    isApiError(400, "INVALID_STAGED_DOCUMENT"),
  );

  assert.equal((await lstat(linkPath)).isSymbolicLink(), true);
  assert.deepEqual(await readFile(outsidePath), validPdf);
  assert.equal(countDocuments(userId), 0);
});

test("rejects non-regular staged paths", async () => {
  const userId = createUser();
  const storage = await createStorage();
  const directoryPath = path.join(storage.staging, "not-a-file");
  await mkdir(directoryPath);

  await assert.rejects(
    uploadDocument(
      userId,
      {
        path: directoryPath,
        originalname: "directory",
        mimetype: "application/pdf",
      },
      metadata(),
      { storage },
    ),
    isApiError(400, "INVALID_STAGED_DOCUMENT"),
  );

  assert.equal(countDocuments(userId), 0);
});
