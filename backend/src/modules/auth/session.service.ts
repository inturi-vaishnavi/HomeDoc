import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  findActiveSessionByTokenHash,
  revokeSessionByTokenHash,
  type AuthenticatedSession,
} from "./auth.repository";

export const SESSION_LIFETIME_SECONDS = 7 * 24 * 60 * 60;
export const SESSION_LIFETIME_MS = SESSION_LIFETIME_SECONDS * 1000;

export interface SessionRecord {
  id: string;
  tokenHash: string;
  expiresAt: string;
}

export interface SessionCredentials {
  token: string;
  record: SessionRecord;
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function createSessionCredentials(
  now: Date = new Date(),
): SessionCredentials {
  const token = randomBytes(32).toString("base64url");

  return {
    token,
    record: {
      id: randomUUID(),
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS).toISOString(),
    },
  };
}

export function findActiveSession(
  token: string,
  now: Date = new Date(),
): AuthenticatedSession | undefined {
  return findActiveSessionByTokenHash(
    hashSessionToken(token),
    now.toISOString(),
  );
}

export function revokeSession(
  token: string,
  revokedAt: Date = new Date(),
): boolean {
  return revokeSessionByTokenHash(hashSessionToken(token), revokedAt.toISOString());
}
