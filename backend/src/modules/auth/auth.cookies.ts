import {
  parse,
  serialize,
  type CookieSerializeOptions,
} from "cookie";
import type { Request, Response } from "express";
import { env } from "../../config/env";
import { SESSION_LIFETIME_SECONDS } from "./session.service";

export const SESSION_COOKIE_NAME = "homedoc_session";
export const SESSION_MAX_AGE_SECONDS = SESSION_LIFETIME_SECONDS;

function getCookieOptions(
  isProduction: boolean,
  maxAge: number,
): CookieSerializeOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isProduction,
    maxAge,
  };
}

export function createSessionCookie(
  token: string,
  isProduction = env.NODE_ENV === "production",
): string {
  return serialize(
    SESSION_COOKIE_NAME,
    token,
    getCookieOptions(isProduction, SESSION_MAX_AGE_SECONDS),
  );
}

export function createClearedSessionCookie(
  isProduction = env.NODE_ENV === "production",
): string {
  return serialize(SESSION_COOKIE_NAME, "", {
    ...getCookieOptions(isProduction, 0),
    expires: new Date(0),
  });
}

export function getSessionToken(request: Pick<Request, "headers">): string | undefined {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) {
    return undefined;
  }

  return parse(cookieHeader)[SESSION_COOKIE_NAME];
}

export function appendSessionCookie(response: Response, token: string): void {
  response.append("Set-Cookie", createSessionCookie(token));
}

export function appendClearedSessionCookie(response: Response): void {
  response.append("Set-Cookie", createClearedSessionCookie());
}
