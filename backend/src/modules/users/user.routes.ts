import { Router } from "express";
import { csrfProtection } from "../../middleware/csrf.middleware";
import { requireAuth } from "../../middleware/require-auth.middleware";
import {
  changePasswordController,
  updateProfileController,
} from "./user.controller";

const userRouter = Router();

userRouter.use(csrfProtection, requireAuth);
userRouter.patch("/me", updateProfileController);
userRouter.post("/me/password", changePasswordController);

export default userRouter;
