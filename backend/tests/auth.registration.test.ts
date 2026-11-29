import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { parse } from "cookie";
import { after, before, test } from "node:test";
import type { Express } from "express";
import type { Server } from "node:http";
import { registrationSchema } from "../src/modules/auth/auth.schemas";

const frontendOrigin = "http://localhost:5173";

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
}

interface SessionRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
}

interface ErrorResponse {
  error: {
    message: string;
    code: string;
    details: Array<{ field: string; message: string }>;
  };
}

let database: Database.Database;
let app: Express;
let server: Server;
let baseUrl: string;
let temporaryDirectory: string;
let createSessionCookie: (
  token: string,
  isProduction?: boolean,
) => string;
let createClearedSessionCookie: (isProduction?: boolean) => string;
let loginTestEmail: string;
let loginTestPassword: string;

before(async () => {
  temporaryDirectory = mkdtempSync(
    path.join(os.tmpdir(), "homedoc-auth-tests-"),
  );
  process.env.DATABASE_PATH = path.join(temporaryDirectory, "test.sqlite");
  process.env.NODE_ENV = "test";
  process.env.FRONTEND_URL = frontendOrigin;

  const { database: testDatabase } = require("../src/database/connection") as {
    database: Database.Database;
  };
  database = testDatabase;
  const { runMigrations } = require("../src/database/migrate") as {
    runMigrations: () => void;
  };
  runMigrations();

  app = (
    require("../src/app") as {
      default: Express;
    }
  ).default;
  const cookieUtilities = require("../src/modules/auth/auth.cookies") as {
    createSessionCookie: (token: string, isProduction?: boolean) => string;
    createClearedSessionCookie: (isProduction?: boolean) => string;
  };
  createSessionCookie = cookieUtilities.createSessionCookie;
  createClearedSessionCookie = cookieUtilities.createClearedSessionCookie;

  await new Promise<void>((resolve, reject) => {
    server = app.listen(0);
    server.once("error", reject);
    server.once("listening", resolve);
  });

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  if (database?.open) {
    database.close();
  }
  if (temporaryDirectory) {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

async function postRegistration(
  body: unknown,
  origin: string | null = frontendOrigin,
  contentType = "application/json",
): Promise<Response> {
  const headers = new Headers();
  if (origin !== null) {
    headers.set("Origin", origin);
  }
  if (contentType) {
    headers.set("Content-Type", contentType);
  }

  return fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

async function postLogin(
  body: unknown,
  emailOrigin = frontendOrigin,
): Promise<Response> {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      Origin: emailOrigin,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

async function getCurrentUser(token?: string, query = ""): Promise<Response> {
  const headers = new Headers();
  if (token) {
    headers.set("Cookie", `homedoc_session=${encodeURIComponent(token)}`);
  }

  return fetch(`${baseUrl}/api/auth/me${query}`, { headers });
}

async function postLogout(
  token?: string,
  origin: string | null = frontendOrigin,
  contentType = "application/json",
): Promise<Response> {
  const headers = new Headers();
  if (token) {
    headers.set("Cookie", `homedoc_session=${encodeURIComponent(token)}`);
  }
  if (origin !== null) {
    headers.set("Origin", origin);
  }
  if (contentType) {
    headers.set("Content-Type", contentType);
  }

  return fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers,
    body: "{}",
  });
}

function getSessionToken(response: Response): string {
  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie);
  const cookiePair = setCookie.split(";")[0];
  assert.ok(cookiePair);
  const token = parse(cookiePair).homedoc_session;
  assert.ok(token);
  return token;
}

async function readError(response: Response): Promise<ErrorResponse> {
  return (await response.json()) as ErrorResponse;
}

test("registers a user, hashes secrets, creates a seven-day session and cookie", async () => {
  const password = "test-password-123";
  const email = `  ${randomUUID()}@EXAMPLE.COM  `;
  const response = await postRegistration({
    name: "  Ada Lovelace  ",
    email,
    password,
  });

  assert.equal(response.status, 201);
  const responseBody = (await response.json()) as {
    message: string;
    data: { user: { id: string; name: string; email: string } };
  };
  assert.equal(responseBody.message, "Account created successfully");
  assert.match(
    responseBody.data.user.id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
  assert.deepEqual(responseBody.data.user, {
    id: responseBody.data.user.id,
    name: "Ada Lovelace",
    email: email.trim().toLowerCase(),
  });

  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Path=\//i);
  assert.match(setCookie, /Max-Age=604800/i);
  assert.doesNotMatch(setCookie, /(?:^|;)\s*Secure(?:;|$)/i);
  assert.doesNotMatch(setCookie, /Domain=/i);

  const cookiePair = setCookie.split(";")[0];
  assert.ok(cookiePair);
  const sessionToken = parse(cookiePair).homedoc_session;
  assert.ok(sessionToken);

  const storedUser = database
    .prepare<[string], UserRow>(
      `SELECT id, full_name, email, password_hash
       FROM users WHERE email = ?`,
    )
    .get(email.trim().toLowerCase());
  assert.ok(storedUser);
  assert.equal(storedUser.id, responseBody.data.user.id);
  assert.equal(storedUser.full_name, "Ada Lovelace");
  assert.notEqual(storedUser.password_hash, password);
  assert.equal(await bcrypt.compare(password, storedUser.password_hash), true);

  const tokenHash = createHash("sha256")
    .update(sessionToken, "utf8")
    .digest("hex");
  const storedSession = database
    .prepare<[string], SessionRow>(
      `SELECT id, user_id, token_hash, expires_at
       FROM sessions WHERE token_hash = ?`,
    )
    .get(tokenHash);
  assert.ok(storedSession);
  assert.equal(storedSession.user_id, storedUser.id);
  assert.notEqual(storedSession.token_hash, sessionToken);
  assert.match(
    storedSession.id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
  const remainingLifetime =
    Date.parse(storedSession.expires_at) - Date.now();
  assert.ok(remainingLifetime > 6 * 24 * 60 * 60 * 1000);
  assert.ok(remainingLifetime <= 7 * 24 * 60 * 60 * 1000);

  const responseText = JSON.stringify(responseBody);
  assert.ok(!responseText.includes(password));
  assert.ok(!responseText.includes(storedUser.password_hash));
  assert.ok(!responseText.includes(sessionToken));
});

test("rejects invalid registration fields with structured validation errors", async () => {
  const invalidRegistrations = [
    { name: "A", email: "valid@example.com", password: "valid-password" },
    { name: "Valid Name", email: "not-an-email", password: "valid-password" },
    { name: "Valid Name", email: "valid@example.com", password: "short" },
    {
      name: "Valid Name",
      email: "valid@example.com",
      password: "é".repeat(37),
    },
  ];

  for (const registration of invalidRegistrations) {
    const response = await postRegistration(registration);
    assert.equal(response.status, 400);
    const body = await readError(response);
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assert.ok(body.error.details.length > 0);
  }
});

test("accepts a password at the 72-byte bcrypt limit", () => {
  const result = registrationSchema.safeParse({
    name: "Valid Name",
    email: "valid@example.com",
    password: "é".repeat(36),
  });

  assert.equal(result.success, true);
});

test("normalizes email and rejects duplicate addresses case-insensitively", async () => {
  const email = `${randomUUID()}@example.com`;
  const firstResponse = await postRegistration({
    name: "Example User",
    email,
    password: "valid-password",
  });
  assert.equal(firstResponse.status, 201);

  const duplicateResponse = await postRegistration({
    name: "Another User",
    email: ` ${email.toUpperCase()} `,
    password: "different-password",
  });
  assert.equal(duplicateResponse.status, 409);

  const body = await readError(duplicateResponse);
  assert.equal(body.error.code, "EMAIL_ALREADY_EXISTS");
  assert.deepEqual(body.error.details, []);
  assert.equal(
    database
      .prepare<[string], { count: number }>(
        "SELECT COUNT(*) AS count FROM users WHERE email = ?",
      )
      .get(email)?.count,
    1,
  );
});

test("rejects missing or untrusted origins and non-JSON writes", async () => {
  const input = {
    name: "CSRF User",
    email: `${randomUUID()}@example.com`,
    password: "valid-password",
  };

  const missingOrigin = await postRegistration(input, null);
  assert.equal(missingOrigin.status, 403);
  assert.equal((await readError(missingOrigin)).error.code, "CSRF_ORIGIN_INVALID");

  const mismatchedOrigin = await postRegistration(input, "https://attacker.example");
  assert.equal(mismatchedOrigin.status, 403);
  assert.equal(
    (await readError(mismatchedOrigin)).error.code,
    "CSRF_ORIGIN_INVALID",
  );

  const wrongContentType = await postRegistration(
    input,
    frontendOrigin,
    "text/plain",
  );
  assert.equal(wrongContentType.status, 415);
  assert.equal(
    (await readError(wrongContentType)).error.code,
    "UNSUPPORTED_MEDIA_TYPE",
  );
});

test("does not leave a user behind when session insertion fails", async () => {
  const email = `${randomUUID()}@example.com`;
  database.exec(`
    CREATE TRIGGER fail_test_session_insert
    BEFORE INSERT ON sessions
    BEGIN
      SELECT RAISE(ABORT, 'forced session insertion failure');
    END
  `);

  try {
    const response = await postRegistration({
      name: "Rollback User",
      email,
      password: "rollback-password",
    });

    assert.equal(response.status, 500);
    const body = await readError(response);
    assert.equal(body.error.code, "INTERNAL_SERVER_ERROR");
    assert.equal(body.error.message, "Internal server error");
    assert.deepEqual(body.error.details, []);
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal(
      database
        .prepare<[string], { count: number }>(
          "SELECT COUNT(*) AS count FROM users WHERE email = ?",
        )
        .get(email)?.count,
      0,
    );
    assert.equal(
      JSON.stringify(body).includes("forced session insertion failure"),
      false,
    );
  } finally {
    database.exec("DROP TRIGGER IF EXISTS fail_test_session_insert");
  }
});

test("cookie utilities apply production security and matching clear attributes", () => {
  const productionCookie = createSessionCookie("test-token", true);
  assert.match(productionCookie, /HttpOnly/i);
  assert.match(productionCookie, /SameSite=Lax/i);
  assert.match(productionCookie, /Path=\//i);
  assert.match(productionCookie, /Max-Age=604800/i);
  assert.match(productionCookie, /(?:^|;)\s*Secure(?:;|$)/i);
  assert.doesNotMatch(productionCookie, /Domain=/i);

  const clearedCookie = createClearedSessionCookie(true);
  assert.match(clearedCookie, /^homedoc_session=/);
  assert.match(clearedCookie, /HttpOnly/i);
  assert.match(clearedCookie, /SameSite=Lax/i);
  assert.match(clearedCookie, /Path=\//i);
  assert.match(clearedCookie, /Max-Age=0/i);
  assert.match(clearedCookie, /Expires=Thu, 01 Jan 1970/i);
  assert.match(clearedCookie, /(?:^|;)\s*Secure(?:;|$)/i);
  assert.doesNotMatch(clearedCookie, /Domain=/i);
});

test("logs in with normalized email and creates a hashed seven-day session", async () => {
  loginTestEmail = `${randomUUID()}@example.com`;
  loginTestPassword = "correct-login-password";
  const registration = await postRegistration({
    name: "Login Test User",
    email: loginTestEmail,
    password: loginTestPassword,
  });
  assert.equal(registration.status, 201);

  const sessionsBefore = database
    .prepare<[string], { count: number }>(
      "SELECT COUNT(*) AS count FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ?)",
    )
    .get(loginTestEmail)?.count;

  const response = await postLogin({
    email: ` ${loginTestEmail.toUpperCase()} `,
    password: loginTestPassword,
  });
  assert.equal(response.status, 200);

  const responseBody = (await response.json()) as {
    message: string;
    data: { user: { id: string; name: string; email: string } };
  };
  assert.equal(responseBody.message, "Login successful");
  assert.deepEqual(responseBody.data.user, {
    id: responseBody.data.user.id,
    name: "Login Test User",
    email: loginTestEmail,
  });

  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie);
  assert.match(setCookie, /^homedoc_session=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Path=\//i);
  assert.match(setCookie, /Max-Age=604800/i);
  assert.doesNotMatch(setCookie, /(?:^|;)\s*Secure(?:;|$)/i);
  assert.doesNotMatch(setCookie, /Domain=/i);

  const cookiePair = setCookie.split(";")[0];
  assert.ok(cookiePair);
  const sessionToken = parse(cookiePair).homedoc_session;
  assert.ok(sessionToken);

  const storedUser = database
    .prepare<[string], UserRow>(
      `SELECT id, full_name, email, password_hash
       FROM users WHERE email = ?`,
    )
    .get(loginTestEmail);
  assert.ok(storedUser);
  const storedSession = database
    .prepare<[string], SessionRow>(
      `SELECT id, user_id, token_hash, expires_at
       FROM sessions WHERE token_hash = ?`,
    )
    .get(
      createHash("sha256").update(sessionToken, "utf8").digest("hex"),
    );
  assert.ok(storedSession);
  assert.equal(storedSession.user_id, storedUser.id);
  assert.notEqual(storedSession.token_hash, sessionToken);
  assert.equal(
    database
      .prepare<[string], { count: number }>(
        "SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?",
      )
      .get(storedUser.id)?.count,
    (sessionsBefore ?? 0) + 1,
  );
  const remainingLifetime =
    Date.parse(storedSession.expires_at) - Date.now();
  assert.ok(remainingLifetime > 6 * 24 * 60 * 60 * 1000);
  assert.ok(remainingLifetime <= 7 * 24 * 60 * 60 * 1000);

  const passwordHash = storedUser.password_hash;
  const responseText = JSON.stringify(responseBody);
  assert.equal(responseText.includes(loginTestPassword), false);
  assert.equal(responseText.includes(passwordHash), false);
  assert.equal(responseText.includes(sessionToken), false);
});

test("returns the same generic unauthorized response for invalid credentials and inactive users", async () => {
  const wrongPassword = await postLogin({
    email: loginTestEmail,
    password: "wrong-login-password",
  });
  const unknownEmail = await postLogin({
    email: `${randomUUID()}@example.com`,
    password: loginTestPassword,
  });

  const inactiveEmail = `${randomUUID()}@example.com`;
  const inactiveRegistration = await postRegistration({
    name: "Inactive User",
    email: inactiveEmail,
    password: "inactive-login-password",
  });
  assert.equal(inactiveRegistration.status, 201);
  database
    .prepare<[string]>("UPDATE users SET is_active = 0 WHERE email = ?")
    .run(inactiveEmail);
  const inactiveAccount = await postLogin({
    email: inactiveEmail,
    password: "inactive-login-password",
  });

  const responses = [wrongPassword, unknownEmail, inactiveAccount];
  const bodies: ErrorResponse[] = [];
  for (const response of responses) {
    assert.equal(response.status, 401);
    bodies.push(await readError(response));
  }

  assert.deepEqual(bodies[0], bodies[1]);
  assert.deepEqual(bodies[1], bodies[2]);
  assert.deepEqual(bodies[0], {
    error: {
      message: "Invalid email or password",
      code: "INVALID_CREDENTIALS",
      details: [],
    },
  });
});

test("limits failed logins to five and excludes successful logins", async () => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const success = await postLogin({
      email: loginTestEmail,
      password: loginTestPassword,
    });
    assert.equal(success.status, 200);
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const failure = await postLogin({
      email: loginTestEmail,
      password: "wrong-login-password",
    });
    assert.equal(failure.status, 401);
  }

  const thirdAdditionalFailure = await postLogin({
    email: loginTestEmail,
    password: "wrong-login-password",
  });
  assert.equal(thirdAdditionalFailure.status, 429);
  assert.deepEqual(await thirdAdditionalFailure.json(), {
    error: {
      message: "Too many login attempts",
      code: "LOGIN_RATE_LIMIT_EXCEEDED",
      details: [],
    },
  });
});

test("returns only the authenticated user's public data from /me", async () => {
  const email = `${randomUUID()}@example.com`;
  const registration = await postRegistration({
    name: "Current User",
    email,
    password: "current-user-password",
  });
  assert.equal(registration.status, 201);
  const token = getSessionToken(registration);
  const registeredUser = (
    (await registration.json()) as {
      data: { user: { id: string; name: string; email: string } };
    }
  ).data.user;

  const response = await getCurrentUser(token, `?user_id=${randomUUID()}`);
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    data: { user: { id: string; name: string; email: string } };
  };
  assert.deepEqual(body, { data: { user: registeredUser } });
  assert.deepEqual(Object.keys(body.data.user).sort(), ["email", "id", "name"]);
});

test("rejects missing, invalid, expired, revoked and inactive-user sessions", async () => {
  const unauthenticated = await getCurrentUser();
  assert.equal(unauthenticated.status, 401);
  assert.equal((await readError(unauthenticated)).error.code, "AUTHENTICATION_REQUIRED");

  const invalidTokenResponse = await getCurrentUser(
    randomBytes(32).toString("base64url"),
  );
  assert.equal(invalidTokenResponse.status, 401);
  assert.equal((await readError(invalidTokenResponse)).error.code, "AUTHENTICATION_REQUIRED");

  const cases = [
    { email: `${randomUUID()}@example.com`, name: "Expired Session", invalidation: "expired" },
    { email: `${randomUUID()}@example.com`, name: "Revoked Session", invalidation: "revoked" },
    { email: `${randomUUID()}@example.com`, name: "Inactive User", invalidation: "inactive" },
  ] as const;

  for (const testCase of cases) {
    const registration = await postRegistration({
      name: testCase.name,
      email: testCase.email,
      password: "valid-session-password",
    });
    assert.equal(registration.status, 201);
    const token = getSessionToken(registration);
    const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");

    if (testCase.invalidation === "expired") {
      database
        .prepare<[string, string]>(
          "UPDATE sessions SET expires_at = ? WHERE token_hash = ?",
        )
        .run("2000-01-01T00:00:00.000Z", tokenHash);
    } else if (testCase.invalidation === "revoked") {
      database
        .prepare<[string, string]>(
          "UPDATE sessions SET revoked_at = ? WHERE token_hash = ?",
        )
        .run(new Date().toISOString(), tokenHash);
    } else {
      database
        .prepare<[string]>("UPDATE users SET is_active = 0 WHERE email = ?")
        .run(testCase.email);
    }

    const response = await getCurrentUser(token);
    assert.equal(response.status, 401, `${testCase.invalidation} session`);
    assert.equal(
      (await readError(response)).error.code,
      "AUTHENTICATION_REQUIRED",
    );
  }
});

test("logout revokes only the presented session and clears its cookie", async () => {
  const email = `${randomUUID()}@example.com`;
  const registration = await postRegistration({
    name: "Logout User",
    email,
    password: "logout-user-password",
  });
  assert.equal(registration.status, 201);
  const token = getSessionToken(registration);
  const user = database
    .prepare<[string], { id: string }>("SELECT id FROM users WHERE email = ?")
    .get(email);
  assert.ok(user);

  const otherToken = randomBytes(32).toString("base64url");
  const otherTokenHash = createHash("sha256")
    .update(otherToken, "utf8")
    .digest("hex");
  database
    .prepare<[string, string, string, string]>(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(
      randomUUID(),
      user.id,
      otherTokenHash,
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    );

  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const response = await postLogout(token);
  assert.equal(response.status, 204);
  assert.equal(await response.text(), "");

  const clearedCookie = response.headers.get("set-cookie");
  assert.ok(clearedCookie);
  assert.match(clearedCookie, /^homedoc_session=/);
  assert.match(clearedCookie, /HttpOnly/i);
  assert.match(clearedCookie, /SameSite=Lax/i);
  assert.match(clearedCookie, /Path=\//i);
  assert.match(clearedCookie, /Max-Age=0/i);
  assert.match(clearedCookie, /Expires=Thu, 01 Jan 1970/i);
  assert.doesNotMatch(clearedCookie, /(?:^|;)\s*Secure(?:;|$)/i);
  assert.doesNotMatch(clearedCookie, /Domain=/i);

  const sessions = database
    .prepare<[string], { token_hash: string; revoked_at: string | null }>(
      `SELECT token_hash, revoked_at
       FROM sessions
       WHERE user_id = ?`,
    )
    .all(user.id);
  const loggedOutSession = sessions.find(
    (session) => session.token_hash === tokenHash,
  );
  assert.ok(loggedOutSession?.revoked_at);
  assert.equal(
    sessions.find((session) => session.token_hash === otherTokenHash)?.revoked_at,
    null,
  );
  assert.equal((await getCurrentUser(token)).status, 401);
  assert.equal((await getCurrentUser(otherToken)).status, 200);
});

test("repeated logout clears invalid cookies and remains idempotent", async () => {
  const token = randomBytes(32).toString("base64url");
  const firstLogout = await postLogout(token);
  assert.equal(firstLogout.status, 204);
  assert.match(firstLogout.headers.get("set-cookie") ?? "", /Max-Age=0/i);

  const repeatedLogout = await postLogout(token);
  assert.equal(repeatedLogout.status, 204);
  assert.match(repeatedLogout.headers.get("set-cookie") ?? "", /Max-Age=0/i);

  const logoutWithoutCookie = await postLogout();
  assert.equal(logoutWithoutCookie.status, 204);
  assert.match(logoutWithoutCookie.headers.get("set-cookie") ?? "", /Max-Age=0/i);
});

test("CSRF protection rejects logout requests without revoking a session", async () => {
  const email = `${randomUUID()}@example.com`;
  const registration = await postRegistration({
    name: "CSRF Logout User",
    email,
    password: "csrf-logout-password",
  });
  assert.equal(registration.status, 201);
  const token = getSessionToken(registration);

  const missingOrigin = await postLogout(token, null);
  assert.equal(missingOrigin.status, 403);
  assert.equal(
    (await readError(missingOrigin)).error.code,
    "CSRF_ORIGIN_INVALID",
  );

  const mismatchedOrigin = await postLogout(token, "https://attacker.example");
  assert.equal(mismatchedOrigin.status, 403);
  assert.equal(
    (await readError(mismatchedOrigin)).error.code,
    "CSRF_ORIGIN_INVALID",
  );

  const wrongContentType = await postLogout(
    token,
    frontendOrigin,
    "text/plain",
  );
  assert.equal(wrongContentType.status, 415);
  assert.equal(
    (await readError(wrongContentType)).error.code,
    "UNSUPPORTED_MEDIA_TYPE",
  );
  assert.equal((await getCurrentUser(token)).status, 200);
});
