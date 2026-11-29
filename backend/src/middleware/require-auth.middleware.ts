import type { RequestHandler } from "express";
import { getSessionToken } from "../modules/auth/auth.cookies";
import { findActiveSession } from "../modules/auth/session.service";
import { ApiError } from "../utils/api-error";

export const requireAuth: RequestHandler = (request, _response, next) => {
  const token = getSessionToken(request);
  const session = token ? findActiveSession(token) : undefined;

  if (!session) {
    next(
      new ApiError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication is required",
      ),
    );
    return;
  }

  request.auth = {
    sessionId: session.sessionId,
    user: session.user,
  };
  next();
};
