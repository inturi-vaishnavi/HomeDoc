import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { database } from "./connection";

interface AppliedMigration {
  filename: string;
}

export function runMigrations(): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const migrationDirectory = path.resolve(__dirname, "migrations");
  const migrationFiles = readdirSync(migrationDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort();
  const appliedMigrations = new Set(
    database
      .prepare<[], AppliedMigration>(
        "SELECT filename FROM schema_migrations",
      )
      .all()
      .map((migration) => migration.filename),
  );
  const recordMigration = database.prepare<[string]>(
    "INSERT INTO schema_migrations (filename) VALUES (?)",
  );

  for (const filename of migrationFiles) {
    if (appliedMigrations.has(filename)) {
      console.log(`Skipped migration: ${filename}`);
      continue;
    }

    try {
      const sql = readFileSync(path.join(migrationDirectory, filename), "utf8");
      database.transaction((migrationSql: string, migrationFilename: string) => {
        database.exec(migrationSql);
        recordMigration.run(migrationFilename);
      })(sql, filename);
      console.log(`Applied migration: ${filename}`);
    } catch (error: unknown) {
      console.error(`Failed to apply migration "${filename}":`, error);
      throw error;
    }
  }
}

if (require.main === module) {
  try {
    runMigrations();
  } catch (error: unknown) {
    console.error("Migration runner stopped:", error);
    process.exitCode = 1;
  }
}
