import { randomUUID } from "node:crypto";
import { database } from "../../database/connection";
import type { PublicUser } from "./auth.schemas";
import type { SessionRecord } from "./session.service";

export interface NewRegistration {
  name: string;
  email: string;
  passwordHash: string;
  session: SessionRecord;
}

export interface AuthenticationUser extends PublicUser {
  passwordHash: string;
  isActive: boolean;
}

export interface AuthenticatedSession {
  sessionId: string;
  user: PublicUser;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("A user with this email already exists");
    this.name = "DuplicateEmailError";
  }
}

const insertUser = database.prepare<[string, string, string, string]>(
  `INSERT INTO users (id, full_name, email, password_hash)
   VALUES (?, ?, ?, ?)`,
);
const insertSession = database.prepare<[string, string, string, string]>(
  `INSERT INTO sessions (id, user_id, token_hash, expires_at)
   VALUES (?, ?, ?, ?)`,
);
const findAuthenticationUser = database.prepare<
  [string],
  {
    id: string;
    full_name: string;
    email: string;
    password_hash: string;
    is_active: number;
  }
>(
  `SELECT id, full_name, email, password_hash, is_active
   FROM users
   WHERE email = ?`,
);
const findActiveSessionStatement = database.prepare<
  [string, string],
  {
    session_id: string;
    user_id: string;
    full_name: string;
    email: string;
  }
>(
  `SELECT sessions.id AS session_id, users.id AS user_id,
          users.full_name, users.email
   FROM sessions
   INNER JOIN users ON users.id = sessions.user_id
   WHERE sessions.token_hash = ?
     AND sessions.expires_at > ?
     AND sessions.revoked_at IS NULL
     AND users.is_active = 1`,
);
const revokeSessionStatement = database.prepare<[string, string]>(
  `UPDATE sessions
   SET revoked_at = ?
   WHERE token_hash = ?
     AND revoked_at IS NULL`,
);
function isDuplicateEmailConstraint(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "SQLITE_CONSTRAINT_UNIQUE" &&
    error.message.includes("users.email")
  );
}

export function createUserWithSession(registration: NewRegistration): PublicUser {
  const createRegistration = database.transaction(
    (input: NewRegistration): PublicUser => {
      const userId = randomUUID();

      insertUser.run(
        userId,
        input.name,
        input.email,
        input.passwordHash,
      );
      insertSession.run(
        input.session.id,
        userId,
        input.session.tokenHash,
        input.session.expiresAt,
      );

      return {
        id: userId,
        name: input.name,
        email: input.email,
      };
    },
  );

  try {
    return createRegistration(registration);
  } catch (error: unknown) {
    if (isDuplicateEmailConstraint(error)) {
      throw new DuplicateEmailError();
    }

    throw error;
  }
}

export function findUserForAuthentication(
  email: string,
): AuthenticationUser | undefined {
  const row = findAuthenticationUser.get(email);

  if (!row) {
    return undefined;
  }

  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
    passwordHash: row.password_hash,
    isActive: row.is_active === 1,
  };
}

export function createSessionForUser(
  userId: string,
  session: SessionRecord,
): void {
  insertSession.run(
    session.id,
    userId,
    session.tokenHash,
    session.expiresAt,
  );
}

export function findActiveSessionByTokenHash(
  tokenHash: string,
  now: string,
): AuthenticatedSession | undefined {
  const row = findActiveSessionStatement.get(tokenHash, now);
  if (!row) {
    return undefined;
  }

  return {
    sessionId: row.session_id,
    user: {
      id: row.user_id,
      name: row.full_name,
      email: row.email,
    },
  };
}

export function revokeSessionByTokenHash(
  tokenHash: string,
  revokedAt: string,
): boolean {
  return revokeSessionStatement.run(revokedAt, tokenHash).changes > 0;
}
