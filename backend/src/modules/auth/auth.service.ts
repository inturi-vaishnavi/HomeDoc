import bcrypt from "bcryptjs";
import {
  createUserWithSession,
  type NewRegistration,
} from "./auth.repository";
import type { PublicUser, RegistrationInput } from "./auth.schemas";
import { createSessionCredentials } from "./session.service";

const BCRYPT_COST_FACTOR = 12;

export interface RegistrationResult {
  user: PublicUser;
  sessionToken: string;
}

export async function registerUser(
  input: RegistrationInput,
): Promise<RegistrationResult> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST_FACTOR);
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
