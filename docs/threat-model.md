# HomeDoc — Security Threat Model

## 1. Purpose

This document identifies security threats that could compromise HomeDoc, evaluates their potential impact, and defines technical mitigations.

It is a development security baseline, not a completed security audit.

## 2. Scope and Trust Boundaries

The threat model covers five components:

| Component | Trust boundary |
|---|---|
| Frontend | Receives user input and displays application data |
| Backend API | Processes requests and enforces access control |
| Database | Stores application records |
| Document storage | Stores uploaded medical files |
| External AI services | May process selected information |

The backend is the primary enforcement point for authentication and authorization. Frontend validation alone is not a security control.

## 3. Threat Identification

### 3.1 Unauthorized Account Access

**Threat:** An attacker gains access to a user's account.

**Attack vectors:**
- Weak or compromised passwords.
- Credential theft.
- Brute-force login attempts.
- Insecure authentication implementation.

**Potential impact:**
- Unauthorized access to medical records.
- Modification or deletion of user data.
- Account compromise.

**Mitigations:**
- Hash passwords using bcryptjs with an appropriate work factor.
- Apply login rate limiting.
- Implement secure session management.
- Enforce appropriate session expiration.
- Revoke sessions on logout.
- Never expose credentials or password hashes.

### 3.2 Broken Access Control

**Threat:** A user accesses another user's resources by manipulating API requests or resource identifiers.

**Example:**

```text
GET /api/documents/{another-users-document-id}
```

**Potential impact:**
- Unauthorized document access.
- Exposure of medication and health records.
- Unauthorized modification or deletion.

**Mitigations:**
- Derive user identity from the authenticated session.
- Scope resource queries to the authenticated user.
- Verify ownership of related records.
- Never trust client-submitted `user_id` values.
- Test resource access using multiple independent accounts.

### 3.3 SQL Injection

**Threat:** Malicious input manipulates database queries.

**Potential impact:**
- Unauthorized data access.
- Modification or deletion of records.
- Database compromise.

**Mitigations:**
- Use parameterized SQL queries.
- Avoid concatenating untrusted input into SQL statements.
- Validate input before database operations.
- Review database queries during code review.

### 3.4 Malicious Document Uploads

**Threat:** An attacker uploads a malicious, malformed or disguised file.

**Attack vectors:**
- Executable files disguised as documents.
- Oversized uploads.
- Malformed PDFs.
- Path traversal through manipulated filenames.

**Potential impact:**
- Server compromise.
- Denial of service.
- Unauthorized file access.
- Exposure of stored documents.

**Mitigations:**
- Allow only explicitly supported file types.
- Validate file signatures, not just extensions.
- Enforce file size limits.
- Generate server-side filenames.
- Prevent path traversal.
- Store uploads outside publicly accessible directories.
- Use safe document parsing libraries.
- Consider malware scanning before production deployment.

**Verified middleware controls:** The upload middleware applies a 10 MiB limit,
filters declared MIME types, generates UUID staging filenames, and tracks staged
paths per request. On parser or metadata errors it attempts to remove that
request's staged files before forwarding the error; cleanup failures are
surfaced with the original error preserved as the cause.

**Remaining risks:** Declared MIME types do not prove file content. Signature
validation, authenticated and CSRF-protected route integration, permanent file
placement, ownership checks, and download/deletion operations are not yet
implemented. The middleware foundation does not constitute a complete or
securely integrated upload feature.

### 3.5 Session Hijacking

**Threat:** An attacker obtains a valid session credential and impersonates a user.

**Attack vectors:**
- Session token exposure.
- Insecure cookies.
- Cross-site scripting.
- Unencrypted network communication.

**Potential impact:**
- Unauthorized account access.
- Exposure of personal health information.

**Mitigations:**
- Use HTTP-only cookies.
- Enable Secure cookies in production.
- Configure appropriate SameSite policies.
- Use HTTPS in production.
- Revoke sessions during logout.
- Avoid storing session credentials in browser local storage.
- Implement appropriate session expiration and renewal.

### 3.6 Cross-Site Scripting (XSS)

**Threat:** Malicious scripts execute in a user's browser.

**Attack vectors:**
- Unsafe HTML insertion.
- Rendering untrusted document content.
- Improper handling of extracted text.

**Potential impact:**
- Session compromise.
- Unauthorized actions through the user's browser.
- Exposure of displayed information.

**Mitigations:**
- Use React's default output escaping.
- Avoid unsafe HTML rendering.
- Sanitize untrusted HTML when rendering is necessary.
- Apply an appropriate Content Security Policy.
- Safely render extracted document content.

### 3.7 Cross-Site Request Forgery (CSRF)

**Threat:** A malicious website causes an authenticated browser to send unintended requests to HomeDoc.

**Potential impact:**
- Unauthorized record modifications.
- Unwanted account actions.
- Data deletion.

**Mitigations:**
- Configure appropriate SameSite cookie policies.
- Implement CSRF protection for state-changing requests where required.
- Validate request origins where appropriate.
- Do not treat CORS as a replacement for CSRF protection.

### 3.8 Sensitive Data Exposure

**Threat:** Personal or medical information is exposed through application logs, error responses, database files or insecure storage.

**Potential impact:**
- Exposure of medical history.
- Credential compromise.
- Privacy violations.

**Mitigations:**
- Never log passwords, session tokens or full medical documents.
- Avoid exposing internal stack traces in production.
- Restrict access to database and document storage.
- Keep secrets outside version control.
- Use HTTPS in production.
- Protect database backups and stored files.

### 3.9 AI Data Leakage

**Threat:** Medical information is unintentionally disclosed through external AI processing or generated output.

**Potential impact:**
- Unauthorized disclosure of health information.
- Exposure of identifying information.
- Loss of user trust.

**Mitigations:**
- Enforce the consent requirements defined in `privacy.md`.
- Minimize information sent to external providers.
- Review third-party data handling practices.
- Avoid unnecessary identifiers in AI requests.
- Prevent sensitive information from appearing in application logs.
- Clearly distinguish generated output from verified records.

### 3.10 Denial of Service

**Threat:** Excessive requests or resource-intensive operations make the application unavailable.

**Attack vectors:**
- Repeated login attempts.
- Excessive API requests.
- Oversized uploads.
- Expensive document-processing requests.

**Potential impact:**
- Slow application performance.
- Service interruption.
- Increased infrastructure costs.

**Mitigations:**
- Apply rate limiting.
- Enforce request and upload size limits.
- Set reasonable processing limits.
- Validate files before processing.
- Monitor application errors and resource consumption.

## 4. Threat Prioritization

Initial qualitative assessment:

| Threat | Likelihood | Impact | Priority |
|---|---|---|---|
| Unauthorized account access | Medium | High | High |
| Broken access control | Medium | Critical | Critical |
| SQL injection | Low–Medium | Critical | High |
| Malicious document uploads | Medium | High | High |
| Session hijacking | Medium | High | High |
| XSS | Medium | High | High |
| CSRF | Medium | High | High |
| Sensitive data exposure | Medium | Critical | Critical |
| AI data leakage | Medium | High | High |
| Denial of service | Medium | Medium | Medium |

These are preliminary estimates, not results of penetration testing. Risk levels should be reassessed as the application evolves.

## 5. Security Verification

The following tests should be performed against the corresponding threats before production release.

| Threat | Verification |
|---|---|
| Account access | Test invalid credentials, login rate limiting and session revocation |
| Broken access control | Verify one account cannot access another account's resources |
| SQL injection | Test database operations with malicious input |
| Malicious uploads | Test unsupported files, oversized files and disguised extensions |
| Session hijacking | Inspect cookie settings and session expiration behavior |
| XSS | Test rendering of malicious HTML and extracted content |
| CSRF | Test unauthorized cross-origin state-changing requests |
| Data exposure | Inspect logs, error responses and storage permissions |
| AI leakage | Verify consent enforcement and inspect data sent to external providers |
| Denial of service | Test request limits and upload restrictions |

Security controls must be tested before they are considered verified.

## 6. Review Criteria

Reassess this threat model when:

- Authentication or authorization mechanisms change.
- New application modules introduce different attack surfaces.
- Document storage or processing changes.
- An external AI provider is integrated.
- New third-party services are introduced.
- Deployment infrastructure changes.
- A security vulnerability is discovered.

For data governance requirements, refer to `privacy.md`. For system structure, refer to `architecture.md`.