import app from "./app";
import { env } from "./config/env";
import { initializeStorage } from "./config/storage";
import { startAfterStorageInitialization } from "./startup";

async function startServer(): Promise<void> {
  await startAfterStorageInitialization(
    initializeStorage,
    () => {
      const server = app.listen(env.PORT, () => {
        console.log(`HomeDoc API listening at http://localhost:${env.PORT}`);
      });

      server.on("error", (error: Error) => {
        console.error("HomeDoc API server encountered a startup or runtime error.");
        process.exitCode = 1;
      });
    },
    () => {
      console.error(
        "Failed to initialize private document storage; API server was not started.",
      );
      process.exitCode = 1;
    },
  );
}

void startServer().catch(() => {
  console.error("Failed to start HomeDoc API.");
  process.exitCode = 1;
});
