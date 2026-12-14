import { Router } from "express";
import rateLimit from "express-rate-limit";
import { csrfProtection } from "../../middleware/csrf.middleware";
import { requireAuth } from "../../middleware/require-auth.middleware";
import {
  currentUserController,
  loginController,
  logoutController,
  registerController,
} from "./auth.controller";
import { loginSchema } from "./auth.schemas";

const authRouter = Router();

authRouter.use(csrfProtection);
authRouter.post("/register", registerController);
authRouter.post("/logout", logoutController);
authRouter.get("/me", requireAuth, currentUserController);
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: (request) => !loginSchema.safeParse(request.body).success,
  handler: (_request, response) => {
    response.status(429).json({
      error: {
        message: "Too many login attempts",
        code: "LOGIN_RATE_LIMIT_EXCEEDED",
        details: [],
      },
    });
  },
});
authRouter.post(
  "/login",
  loginRateLimiter,
  loginController,
);

export default authRouter;
