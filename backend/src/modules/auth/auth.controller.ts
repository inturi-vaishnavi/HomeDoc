import type { RequestHandler } from "express";
import { ApiError } from "../../utils/api-error";
import {
  appendClearedSessionCookie,
  appendSessionCookie,
  getSessionToken,
} from "./auth.cookies";
import { DuplicateEmailError } from "./auth.repository";
import { loginSchema, registrationSchema } from "./auth.schemas";
import { loginUser, registerUser } from "./auth.service";
import { revokeSession } from "./session.service";

function validationError(issues: Array<{ path: PropertyKey[]; message: string }>): ApiError {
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

export const registerController: RequestHandler = async (
  request,
  response,
) => {
  const validation = registrationSchema.safeParse(request.body);

  if (!validation.success) {
    throw validationError(validation.error.issues);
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

export const loginController: RequestHandler = async (request, response) => {
  const validation = loginSchema.safeParse(request.body);

  if (!validation.success) {
    throw validationError(validation.error.issues);
  }

  const result = await loginUser(validation.data);
  if (!result) {
    throw new ApiError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password",
    );
  }

  appendSessionCookie(response, result.sessionToken);
  response.status(200).json({
    message: "Login successful",
    data: { user: result.user },
  });
};

export const logoutController: RequestHandler = (request, response) => {
  const token = getSessionToken(request);
  if (token) {
    revokeSession(token);
  }

  appendClearedSessionCookie(response);
  response.status(204).end();
};

export const currentUserController: RequestHandler = (request, response) => {
  if (!request.auth) {
    throw new ApiError(
      401,
      "AUTHENTICATION_REQUIRED",
      "Authentication is required",
    );
  }

  response.status(200).json({ data: { user: request.auth.user } });
};
