import "dotenv/config";
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";

// Resolve relative database paths from the backend working directory.
export const databasePath = path.resolve(
  process.cwd(),
  process.env.DATABASE_PATH || "./data/homedoc.sqlite",
);

function createDatabase(): Database.Database {
  try {
    // Ensure the database's parent directory exists before opening the file.
    mkdirSync(path.dirname(databasePath), { recursive: true });

    const connection = new Database(databasePath);
    try {
      // Enable referential integrity, concurrent read support, and bounded lock waits.
      connection.pragma("foreign_keys = ON");
      connection.pragma("journal_mode = WAL");
      connection.pragma("busy_timeout = 5000");
      return connection;
    } catch (error: unknown) {
      connection.close();
      throw error;
    }
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to initialize SQLite database at "${databasePath}": ${detail}`,
      { cause: error },
    );
  }
}

export const database = createDatabase();
