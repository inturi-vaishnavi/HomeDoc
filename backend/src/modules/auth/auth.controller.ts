import type { RequestHandler } from "express";
import { ApiError } from "../../utils/api-error";
import { appendSessionCookie } from "./auth.cookies";
import { DuplicateEmailError } from "./auth.repository";
import { registrationSchema } from "./auth.schemas";
import { registerUser } from "./auth.service";

export const registerController: RequestHandler = async (
  request,
  response,
) => {
  const validation = registrationSchema.safeParse(request.body);

  if (!validation.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Invalid request data",
      validation.error.issues.map((issue) => ({
        field: issue.path.map(String).join("."),
        message: issue.message,
      })),
    );
  }

  try {
    const result = await registerUser(validation.data);
    appendSessionCookie(response, result.sessionToken);
    response.status(201).json({
      message: "Account created successfully",
      data: { user: result.user },
    });
  } catch (error: unknown) {
    if (error instanceof DuplicateEmailError) {
      throw new ApiError(
        409,
        "EMAIL_ALREADY_EXISTS",
        "An account with this email already exists",
      );
    }

    throw error;
  }
};
