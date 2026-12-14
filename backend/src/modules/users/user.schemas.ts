import { z } from "zod";
import { passwordSchema } from "../auth/auth.schemas";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100),
});

const currentPasswordSchema = z
  .string()
  .min(1)
  .refine(
    (password) => Buffer.byteLength(password, "utf8") <= 72,
    "Password must not exceed 72 UTF-8 bytes",
  );

export const changePasswordSchema = z.object({
  currentPassword: currentPasswordSchema,
  newPassword: passwordSchema,
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
