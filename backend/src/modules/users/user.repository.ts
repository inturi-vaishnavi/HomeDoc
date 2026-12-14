import { database } from "../../database/connection";
import type { PublicUser } from "../auth/auth.schemas";

interface UserRow {
  id: string;
  full_name: string;
  email: string;
}

interface PasswordHashRow {
  password_hash: string;
}

const updateFullNameStatement = database.prepare<[string, string, string]>(
  `UPDATE users
   SET full_name = ?, updated_at = ?
   WHERE id = ? AND is_active = 1`,
);
const findPublicUserStatement = database.prepare<[string], UserRow>(
  `SELECT id, full_name, email
   FROM users
   WHERE id = ? AND is_active = 1`,
);
const findPasswordHashStatement = database.prepare<[string], PasswordHashRow>(
  `SELECT password_hash
   FROM users
   WHERE id = ? AND is_active = 1`,
);
const updatePasswordStatement = database.prepare<
  [string, string, string, string]
>(
  `UPDATE users
   SET password_hash = ?, updated_at = ?
   WHERE id = ? AND password_hash = ? AND is_active = 1`,
);
const revokeAllSessionsStatement = database.prepare<[string, string]>(
  `UPDATE sessions
   SET revoked_at = ?
   WHERE user_id = ? AND revoked_at IS NULL`,
);

function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    name: row.full_name,
    email: row.email,
  };
}

export function updateUserFullName(
  userId: string,
  name: string,
  updatedAt: string,
): PublicUser | undefined {
  const updateProfile = database.transaction((): PublicUser | undefined => {
    const result = updateFullNameStatement.run(name, updatedAt, userId);
    if (result.changes === 0) {
      return undefined;
    }

    const row = findPublicUserStatement.get(userId);
    return row ? toPublicUser(row) : undefined;
  });

  return updateProfile();
}

export function getPasswordHashForUser(userId: string): string | undefined {
  return findPasswordHashStatement.get(userId)?.password_hash;
}

export function updatePasswordAndRevokeSessions(
  userId: string,
  currentPasswordHash: string,
  newPasswordHash: string,
  updatedAt: string,
): boolean {
  const changePassword = database.transaction(() => {
    const result = updatePasswordStatement.run(
      newPasswordHash,
      updatedAt,
      userId,
      currentPasswordHash,
    );
    if (result.changes === 0) {
      return false;
    }

    revokeAllSessionsStatement.run(updatedAt, userId);
    return true;
  });

  return changePassword();
}
