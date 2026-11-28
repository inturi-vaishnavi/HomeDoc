import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { env } from "./config/env";
import { errorMiddleware } from "./middleware/error.middleware";
import apiRouter from "./routes";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: {
          message: "Too many requests",
          code: "RATE_LIMIT_EXCEEDED",
          details: [],
        },
      });
    },
  }),
);
app.use("/api", apiRouter);
app.use((_request, response) => {
  response.status(404).json({
    error: {
      message: "Route not found",
      code: "NOT_FOUND",
      details: [],
    },
  });
});
app.use(errorMiddleware);

export default app;
