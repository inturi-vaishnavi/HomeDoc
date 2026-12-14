# HomeDoc — Activity Log

This document records the development progress, completed tasks, testing, issues, and Git milestones of HomeDoc.

---

## 28 November 2026 — Project Foundation

### Completed

- Established the HomeDoc repository and development branch.
- Created the backend directory structure.
- Configured Node.js, TypeScript and npm.
- Installed backend dependencies.
- Configured environment variables and `.gitignore`.
- Set up SQLite using `better-sqlite3`.
- Implemented the database connection with:
  - Foreign key enforcement.
  - WAL journal mode.
  - 5000 ms busy timeout.
- Created the migration runner.
- Designed and created 10 database migrations:
  1. Users
  2. Sessions
  3. User preferences
  4. Medical documents
  5. Document extractions
  6. Medications
  7. Medication logs
  8. Health measurements
  9. Appointments
  10. Audit logs
- Implemented the initial Express backend foundation.
- Added environment validation using Zod.
- Added Helmet security middleware.
- Configured credentialed CORS.
- Added JSON request parsing with a 1 MB limit.
- Added API rate limiting.
- Implemented centralized error handling.
- Created the health-check endpoint at `/api/health`.
- Created the API route registration structure.
- Implemented server startup and error handling.

### Verification

- All 10 migrations recorded successfully.
- Verified all 11 database tables, including `schema_migrations`.
- Verified repeated migration execution.
- TypeScript typecheck passed.
- TypeScript build passed.
- Health endpoint returned HTTP 200.
- CORS credentials header verified.
- Unknown routes returned HTTP 404.
- Production error responses did not expose stack traces.
- Invalid environment configuration was rejected.

### Git

- Active branch: `feature/homedoc-mvp`
- Commit: `b668d3d`
- Commit message: `feat: establish backend and database foundation`
- Working tree verified clean after commit.

### Current Project Status

Completed:
- Project foundation
- Database foundation
- Express backend foundation

Pending:
- Authentication and user management
- Medical document management
- Medication management
- Health measurements
- Appointment management
- Frontend implementation
- AI-assisted functionality
- Comprehensive testing and deployment

### Next Steps

1. Design authentication API contracts.
2. Implement user registration.
3. Implement password hashing and login.
4. Implement secure session management.
5. Add authentication middleware.
6. Test authentication workflows.

---

## Development Documentation Policy

For every important milestone, record:

- Features implemented
- Files created or modified
- Technical decisions
- Tests performed and their results
- Problems encountered and resolutions
- Git commit reference
- Remaining tasks

---

## 29 November 2026 — Authentication Lifecycle

### Completed

- Implemented server-side session validation using SHA-256 token hashes.
- Reject expired, revoked and inactive-user sessions.
- Added authentication middleware that attaches the authenticated session
  and safe public user data to the request.
- Implemented `GET /api/auth/me` with a safe public-user response.
- Implemented idempotent `POST /api/auth/logout`, revoking only the presented
  session and clearing the cookie even when the session is invalid.
- Preserved the existing CSRF Origin and JSON content-type checks.
- Updated the API contracts and implementation tracker.

### Verification

- `npm run typecheck` — passed.
- `npm run build` — passed.
- `npm test` — passed (15 tests, 0 failures), including authenticated and
  unauthenticated `/me`, missing/invalid/expired/revoked/inactive sessions,
  logout revocation isolation, repeated logout, cookie clearing and CSRF.
- No migration or dependency changes were required.

### Remaining

- Application-resource authorization and user-scoped data access remain
  unimplemented.
- No Git commit was created for this milestone.

---

## Profile & Password Management

### Completed

- Added authenticated `PATCH /api/users/me` to trim and validate the user's
  name, update `updated_at`, and return only public user fields.
- Added authenticated `POST /api/users/me/password` to verify the current
  password and apply the existing bcrypt hashing policy to the new password.
- Password changes atomically update the password hash and revoke all active
  sessions; the current cookie is cleared so the user must log in again.
- Reused the existing database connection, auth middleware, CSRF protection,
  password validation and error response format. No schema or dependency
  changes were needed.
- Updated the API contracts and implementation tracker.

### Verification

- `npm run typecheck` — passed.
- `npm run build` — passed.
- `npm test` — passed (22 tests, 0 failures), including profile validation and
  user isolation, CSRF rejection, password validation, incorrect current
  password, successful password change and revocation of all sessions.
- `git diff --check` — passed.
- No Git commit was created.

### Remaining

- Account deletion and application-resource authorization remain
  unimplemented.

---

## 14 December 2026 — Authorization & User Data Isolation Audit

### Completed

- Completed a read-only audit of authentication, database ownership relationships,
  resource route registration, authorization tests, and related documentation.
- Confirmed authentication and user-profile isolation are implemented.
- Confirmed document, extraction, medication, medication-log, measurement, and
  appointment APIs are not registered.
- No resource-level cross-user exposure was verified because those endpoints
  do not exist yet.
- Identified that the existing foreign keys verify related records exist but do
  not guarantee related records have the same owner.
- Recommended implementing documents and extractions first because of their
  sensitive medical content.

### Remaining

- Resource-level ownership enforcement and cross-user isolation tests remain
  pending for all resource modules.

---

## 14 December 2026 — Medical Document Schema & Contract Alignment

### Completed

- Added migration `011_add_document_title_and_date.sql` with nullable
  `title` and `document_date` columns on `medical_documents`.
- Updated the planned document API contract: title and category are required
  for new uploads, category maps to `document_type`, and optional
  `documentDate` maps to `document_date` in `YYYY-MM-DD` format.
- Documented the original filename as untrusted display metadata, an
  authenticated owner-verified download endpoint, and soft deletion through
  `deleted_at` without immediate hard deletion of the database record.
- Updated the implementation tracker for this schema and contract alignment.
  Upload, storage, and document API implementation remain pending.

### Verification

- In-memory migration preservation check — passed; existing document values
  remained unchanged and both added columns were `NULL`.
- `npm test` — passed (22 tests, 0 failures); migration 011 applied in the
  test database.
- `git diff --check` — passed.
- No migration was run against the configured application database.
- No Git commit was created.

---

## 14 December 2026 — Document Upload Middleware Foundation

### Completed

- Implemented the Multer middleware foundation for one document file per
  request, UUID-generated staging filenames, a 10 MiB file limit, bounded
  multipart input, and an allowlist for declared PDF, JPEG and PNG MIME types.
- Added request-scoped cleanup for staged or partially written files when
  parsing or metadata validation fails. Cleanup failures are surfaced, with
  the original upload error retained as the cause.
- Documented that application startup must await storage initialization before
  accepting uploads.
- Upload routes, content-signature validation, permanent file placement and
  document database operations remain pending.

### Verification

- `npm test` — passed (36 tests, 0 failures).
- `npm run typecheck` — passed.
- `npm run build` — passed.
- `git diff --check` — passed, with existing line-ending warnings.
- No Git commit was created.
