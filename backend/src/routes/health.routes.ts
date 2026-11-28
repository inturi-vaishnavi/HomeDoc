import { Router } from "express";

const healthRouter = Router();

healthRouter.get("/health", (_request, response) => {
  response.json({ status: "ok", message: "HomeDoc API is running" });
});

export default healthRouter;
