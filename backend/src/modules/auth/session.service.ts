import { createHash, randomBytes, randomUUID } from "node:crypto";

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

export function createSessionCredentials(
  now: Date = new Date(),
): SessionCredentials {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");

  return {
    token,
    record: {
      id: randomUUID(),
      tokenHash,
      expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS).toISOString(),
    },
  };
}
