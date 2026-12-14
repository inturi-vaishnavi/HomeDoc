import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  initializeStorage,
  resolveStoragePaths,
} from "../src/config/storage";

const backendDirectory = path.resolve(__dirname, "..");

function restoreStorageDirectory(value: string | undefined): void {
  if (value === undefined) {
    delete process.env.HOMEDOC_STORAGE_DIR;
  } else {
    process.env.HOMEDOC_STORAGE_DIR = value;
  }
}

test("resolves the default storage root inside the backend", () => {
  const originalValue = process.env.HOMEDOC_STORAGE_DIR;
  delete process.env.HOMEDOC_STORAGE_DIR;

  try {
    const paths = resolveStoragePaths();
    const root = path.join(backendDirectory, "storage");

    assert.equal(paths.root, root);
    assert.equal(paths.staging, path.join(root, "staging"));
    assert.equal(paths.documents, path.join(root, "documents"));
  } finally {
    restoreStorageDirectory(originalValue);
  }
});

test("uses HOMEDOC_STORAGE_DIR for the storage root", () => {
  const temporaryDirectory = mkdtempSync(
    path.join(os.tmpdir(), "homedoc-storage-config-"),
  );
  const customRoot = path.join(temporaryDirectory, "private-files");
  const originalValue = process.env.HOMEDOC_STORAGE_DIR;
  process.env.HOMEDOC_STORAGE_DIR = customRoot;

  try {
    const paths = resolveStoragePaths();

    assert.equal(paths.root, customRoot);
    assert.equal(paths.staging, path.join(customRoot, "staging"));
    assert.equal(paths.documents, path.join(customRoot, "documents"));
  } finally {
    restoreStorageDirectory(originalValue);
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test("resolves a relative HOMEDOC_STORAGE_DIR against the backend without creating directories", () => {
  const originalValue = process.env.HOMEDOC_STORAGE_DIR;
  const relativePath = "custom-private-storage";
  process.env.HOMEDOC_STORAGE_DIR = relativePath;
  const expectedRoot = path.resolve(backendDirectory, relativePath);
  const expectedDirectories = [
    expectedRoot,
    path.join(expectedRoot, "staging"),
    path.join(expectedRoot, "documents"),
  ];
  const existingDirectories = expectedDirectories.map(existsSync);

  try {
    const paths = resolveStoragePaths();

    assert.equal(paths.root, expectedRoot);
    assert.equal(paths.staging, path.resolve(expectedRoot, "staging"));
    assert.equal(paths.documents, path.resolve(expectedRoot, "documents"));
    assert.deepEqual(
      expectedDirectories.map(existsSync),
      existingDirectories,
    );
  } finally {
    restoreStorageDirectory(originalValue);
  }
});

test("creates staging and documents directories and allows repeated initialization", async () => {
  const temporaryDirectory = mkdtempSync(
    path.join(os.tmpdir(), "homedoc-storage-init-"),
  );
  const paths = resolveStoragePaths(path.join(temporaryDirectory, "private"));

  try {
    await initializeStorage(paths.root);
    await initializeStorage(paths.root);

    assert.equal((await stat(paths.staging)).isDirectory(), true);
    assert.equal((await stat(paths.documents)).isDirectory(), true);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test("surfaces storage initialization failures without embedding absolute paths", async () => {
  const temporaryDirectory = mkdtempSync(
    path.join(os.tmpdir(), "homedoc-storage-failure-"),
  );
  const rootFile = path.join(temporaryDirectory, "not-a-directory");
  writeFileSync(rootFile, "file");

  try {
    await assert.rejects(
      initializeStorage(rootFile),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.equal(
          error.message,
          "Failed to initialize private document storage.",
        );
        assert.ok(error.cause instanceof Error);
        assert.equal(error.message.includes(temporaryDirectory), false);
        return true;
      },
    );
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
