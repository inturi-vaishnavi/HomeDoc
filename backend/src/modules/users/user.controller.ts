import type { RequestHandler } from "express";
import { appendClearedSessionCookie } from "../auth/auth.cookies";
import { ApiError } from "../../utils/api-error";
import { changePassword, updateProfile } from "./user.service";
import {
  changePasswordSchema,
  updateProfileSchema,
} from "./user.schemas";

function validationError(
  issues: Array<{ path: PropertyKey[]; message: string }>,
): ApiError {
  return new ApiError(
    400,
    "VALIDATION_ERROR",
    "Invalid request data",
    issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    })),
  );
}

function getAuthenticatedUserId(request: Express.Request): string {
  if (!request.auth) {
    throw new ApiError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Authentication is required",
    );
  }

  return request.auth.user.id;
}

export const updateProfileController: RequestHandler = async (
  request,
  response,
) => {
  const validation = updateProfileSchema.safeParse(request.body);
  if (!validation.success) {
    throw validationError(validation.error.issues);
  }

  const user = await updateProfile(
    getAuthenticatedUserId(request),
    validation.data,
  );
  if (!user) {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }

  response.status(200).json({
    message: "Profile updated successfully",
    data: { user },
  });
};

export const changePasswordController: RequestHandler = async (
  request,
  response,
) => {
  const validation = changePasswordSchema.safeParse(request.body);
  if (!validation.success) {
    throw validationError(validation.error.issues);
  }

  const result = await changePassword(
    getAuthenticatedUserId(request),
    validation.data,
  );

  if (result === "user-not-found") {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }
  if (result === "invalid-current-password") {
    throw new ApiError(
      401,
      "CURRENT_PASSWORD_INVALID",
      "Current password is incorrect",
    );
  }

  appendClearedSessionCookie(response);
  response.status(200).json({ message: "Password updated successfully" });
};
