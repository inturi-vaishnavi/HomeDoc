import { mkdir } from "node:fs/promises";
import path from "node:path";

export interface StoragePaths {
  readonly root: string;
  readonly staging: string;
  readonly documents: string;
}

const backendDirectory = path.resolve(__dirname, "../..");

export function resolveStoragePaths(
  configuredDirectory: string | undefined = process.env.HOMEDOC_STORAGE_DIR,
): StoragePaths {
  if (configuredDirectory !== undefined && configuredDirectory.trim() === "") {
    throw new Error("HOMEDOC_STORAGE_DIR must not be empty.");
  }

  const root =
    configuredDirectory === undefined
      ? path.join(backendDirectory, "storage")
      : path.resolve(backendDirectory, configuredDirectory);

  return {
    root,
    staging: path.join(root, "staging"),
    documents: path.join(root, "documents"),
  };
}

export const storagePaths = resolveStoragePaths();

export async function initializeStorage(
  rootDirectory: string = storagePaths.root,
): Promise<void> {
  try {
    await Promise.all([
      mkdir(path.join(rootDirectory, "staging"), { recursive: true }),
      mkdir(path.join(rootDirectory, "documents"), { recursive: true }),
    ]);
  } catch (error: unknown) {
    throw new Error("Failed to initialize private document storage.", {
      cause: error,
    });
  }
}
