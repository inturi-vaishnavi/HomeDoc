import bcrypt from "bcryptjs";
import {
  createSessionForUser,
  createUserWithSession,
  findUserForAuthentication,
  type NewRegistration,
} from "./auth.repository";
import type {
  LoginInput,
  PublicUser,
  RegistrationInput,
} from "./auth.schemas";
import { createSessionCredentials } from "./session.service";

export const BCRYPT_COST_FACTOR = 12;
// Keep unknown-email login checks comparable to checks for stored password hashes.
const DUMMY_PASSWORD_HASH =
  "$2b$12$YJXc3Gr1eR2fyhE.3qPQceuy13jqrBkt0NNChY.KdHA5G8eJacarq";

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST_FACTOR);
}

export function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export interface AuthSessionResult {
  user: PublicUser;
  sessionToken: string;
}

export async function registerUser(
  input: RegistrationInput,
): Promise<AuthSessionResult> {
  const passwordHash = await hashPassword(input.password);
  const session = createSessionCredentials();

  const registration: NewRegistration = {
    name: input.name,
    email: input.email,
    passwordHash,
    session: session.record,
  };
  const user = createUserWithSession(registration);

  return {
    user,
    sessionToken: session.token,
  };
}

export async function loginUser(
  input: LoginInput,
): Promise<AuthSessionResult | undefined> {
  const user = findUserForAuthentication(input.email);
  const passwordMatches = await verifyPassword(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!user || !user.isActive || !passwordMatches) {
    return undefined;
  }

  const session = createSessionCredentials();
  createSessionForUser(user.id, session.record);

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
    },
    sessionToken: session.token,
  };
}
