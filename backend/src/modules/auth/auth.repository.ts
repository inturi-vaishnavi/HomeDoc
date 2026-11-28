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
