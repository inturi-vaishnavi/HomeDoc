import app from "./app";
import { env } from "./config/env";

const server = app.listen(env.PORT, () => {
  console.log(`HomeDoc API listening at http://localhost:${env.PORT}`);
});

server.on("error", (error: Error) => {
  console.error("Failed to start HomeDoc API:", error);
  process.exitCode = 1;
});
