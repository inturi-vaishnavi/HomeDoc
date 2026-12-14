import {
  getPasswordHashForUser,
  updatePasswordAndRevokeSessions,
  updateUserFullName,
} from "./user.repository";
import type {
  ChangePasswordInput,
  UpdateProfileInput,
} from "./user.schemas";
import { hashPassword, verifyPassword } from "../auth/auth.service";
import type { PublicUser } from "../auth/auth.schemas";

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<PublicUser | undefined> {
  return updateUserFullName(userId, input.name, new Date().toISOString());
}

export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<"changed" | "invalid-current-password" | "user-not-found"> {
  const currentPasswordHash = getPasswordHashForUser(userId);
  if (!currentPasswordHash) {
    return "user-not-found";
  }

  if (!(await verifyPassword(input.currentPassword, currentPasswordHash))) {
    return "invalid-current-password";
  }

  const newPasswordHash = await hashPassword(input.newPassword);
  const changed = updatePasswordAndRevokeSessions(
    userId,
    currentPasswordHash,
    newPasswordHash,
    new Date().toISOString(),
  );

  return changed ? "changed" : "invalid-current-password";
}
