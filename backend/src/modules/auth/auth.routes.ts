import { Router } from "express";
import { csrfProtection } from "../../middleware/csrf.middleware";
import { registerController } from "./auth.controller";

const authRouter = Router();

authRouter.use(csrfProtection);
authRouter.post("/register", registerController);

export default authRouter;
