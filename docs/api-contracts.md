# HomeDoc — API Contracts

## 1. Overview

HomeDoc exposes a REST API through an Express backend.

### Base URL

Development:

```text
http://localhost:4000/api
```

### API Conventions

| Convention | Standard |
|---|---|
| Architecture | REST |
| Data format | JSON |
| Character encoding | UTF-8 |
| API prefix | `/api` |
| Authentication | Server-managed sessions |
| Request validation | Zod |
| Resource identifiers | UUID |
| Timestamps | ISO 8601 |

Unless explicitly marked as implemented, the endpoints in this document are planned contracts.

## 2. Response Standards

### Successful response

```json
{
  "message": "Operation completed successfully",
  "data": {}
}
```

Collection responses:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 0
  }
}
```

### Error response

```json
{
  "error": {
    "message": "A descriptive error message",
    "code": "VALIDATION_ERROR",
    "details": []
  }
}
```

Validation errors may include field-level details:

```json
{
  "error": {
    "message": "Invalid request data",
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "email",
        "message": "Enter a valid email address"
      }
    ]
  }
}
```

### HTTP Status Codes

| Status | Meaning |
|---|---|
| 200 | Request successful |
| 201 | Resource created |
| 204 | Successful request with no response body |
| 400 | Invalid request |
| 401 | Authentication required or invalid |
| 403 | Request is forbidden, including a rejected CSRF origin |
| 404 | Resource not found |
| 409 | Resource conflict |
| 413 | Uploaded file exceeds allowed size |
| 415 | Unsupported file type |
| 422 | Request data cannot be processed |
| 429 | Rate limit exceeded |
| 500 | Internal server error |

## 3. Health Check

### GET `/health`

**Status:** Implemented

Checks whether the backend API is running.

Response — `200 OK`

```json
{
  "status": "ok",
  "message": "HomeDoc API is running"
}
```

## 4. Authentication APIs

Authentication uses server-managed sessions.
Unsafe authentication requests require an `Origin` matching the configured
frontend origin and an `application/json` content type.

### POST `/auth/register`

**Status:** Implemented

Creates a new user account.

Request:

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "StrongPassword123"
}
```

Response — `201 Created`

```json
{
  "message": "Account created successfully",
  "data": {
    "user": {
      "id": "user-uuid",
      "name": "John Doe",
      "email": "john@example.com"
    }
  }
}
```

### POST `/auth/login`

**Status:** Implemented

Authenticates an existing user.

Request:

```json
{
  "email": "john@example.com",
  "password": "StrongPassword123"
}
```

Response — `200 OK`

```json
{
  "message": "Login successful",
  "data": {
    "user": {
      "id": "user-uuid",
      "name": "John Doe",
      "email": "john@example.com"
    }
  }
}
```

A successful login establishes a session using an HTTP-only cookie.

### POST `/auth/logout`

**Status:** Implemented

Ends the current authenticated session.

Request body: none.

Response — `204 No Content`

The session matching the presented cookie is revoked and the cookie is cleared.
The endpoint is idempotent and clears the cookie even when it is missing,
expired, revoked or otherwise invalid.

### GET `/auth/me`

**Status:** Implemented

Retrieves the currently authenticated user.

Requires a valid session cookie. Missing, invalid, expired, revoked or
inactive-user sessions receive `401 Unauthorized`.

Response — `200 OK`

```json
{
  "data": {
    "user": {
      "id": "user-uuid",
      "name": "John Doe",
      "email": "john@example.com"
    }
  }
}
```

## 5. User Profile and Preferences

All endpoints require authentication.

### PATCH `/users/me`

**Status:** Implemented

Updates the authenticated user's name. The name is trimmed and must contain
2–100 characters. The user identity is taken from the authenticated session;
the request cannot select another user.

Request:

```json
{
  "name": "John Smith"
}
```

Response — `200 OK`

```json
{
  "message": "Profile updated successfully",
  "data": {
    "user": {
      "id": "user-uuid",
      "name": "John Smith",
      "email": "john@example.com"
    }
  }
}
```

Invalid input receives `400 VALIDATION_ERROR`; unauthenticated requests receive
`401 Unauthorized`.

### POST `/users/me/password`

**Status:** Implemented

Changes the authenticated user's password. `newPassword` must be at least
8 characters and no more than 72 UTF-8 bytes.

Request:

```json
{
  "currentPassword": "CurrentPassword123",
  "newPassword": "NewPassword123"
}
```

Response — `200 OK`

```json
{
  "message": "Password updated successfully"
}
```

A successful change revokes all of the user's existing sessions, including
the current session, and clears the session cookie. The user must log in again.
An incorrect current password receives `401 CURRENT_PASSWORD_INVALID`;
invalid input receives `400 VALIDATION_ERROR`. Passwords and password hashes
are never included in responses.

Both write endpoints require the configured frontend `Origin` and
`application/json` content type.

### GET `/users/me/preferences`

Retrieves user preferences.

### PATCH `/users/me/preferences`

Updates supported preferences.

Request:

```json
{
  "timezone": "Asia/Kolkata",
  "notificationsEnabled": true
}
```

## 6. Medical Document APIs

All endpoints require authentication.

**Status:** Planned

### GET `/documents`

Retrieves the user's medical documents.

### POST `/documents`

Uploads a medical document using `multipart/form-data`.

Fields:
- `file` — Required document.
- `title` — Required title.
- `category` — Required document category; maps to `medical_documents.document_type`.
  Supported values: `prescription`, `blood_report`, `scan_report`,
  `discharge_summary`, `medical_bill`, `other`.
- `documentDate` — Optional date-only value in `YYYY-MM-DD` format; maps to
  `medical_documents.document_date`.

The original filename comes from multipart file metadata and is retained only
as untrusted display metadata. It is never used as a filesystem path.

### GET `/documents/:documentId`

Retrieves document metadata.

### PATCH `/documents/:documentId`

Updates document metadata.

### DELETE `/documents/:documentId`

Soft-deletes the document by setting `deleted_at`. A deleted document is no
longer available through normal list, detail, or download operations. Physical
file cleanup is handled separately; the database record is retained and is not
immediately hard-deleted.

### GET `/documents/:documentId/download`

**Status:** Planned

Downloads the document file. Requires authentication and verifies that the
document belongs to the authenticated user. Storage paths are not exposed.

### POST `/documents/:documentId/extractions`

Initiates document text extraction.

### GET `/documents/:documentId/extractions`

Retrieves extraction results.

### PATCH `/documents/:documentId/extractions/:extractionId`

Updates extracted information before confirmation.

### POST `/documents/:documentId/extractions/:extractionId/confirm`

Confirms reviewed extraction results and saves approved information.

## 7. Medication APIs

All endpoints require authentication.

### GET `/medications`

Retrieves the user's medications.

### POST `/medications`

Creates a medication record.

Request:

```json
{
  "name": "Example Medication",
  "dosage": "500 mg",
  "frequency": "Twice daily",
  "scheduleTimes": [
    "09:00",
    "21:00"
  ],
  "startDate": "2026-11-28",
  "endDate": "2026-12-05",
  "instructions": "Take after food"
}
```

### GET `/medications/:medicationId`

Retrieves medication details.

### PATCH `/medications/:medicationId`

Updates medication information or schedule.

### DELETE `/medications/:medicationId`

Deletes or archives a medication.

### GET `/medications/:medicationId/logs`

Retrieves medication activity history.

### POST `/medications/:medicationId/logs`

Records a medication event.

Request:

```json
{
  "status": "taken",
  "scheduledAt": "2026-11-28T09:00:00+05:30",
  "takenAt": "2026-11-28T09:10:00+05:30",
  "notes": ""
}
```

Supported statuses:

- `taken`
- `skipped`
- `missed`

## 8. Health Measurement APIs

All endpoints require authentication.

### GET `/measurements`

Retrieves health measurement history.

Optional query parameters:

- `type`
- `from`
- `to`
- `page`
- `limit`

### POST `/measurements`

Creates a health measurement.

Request:

```json
{
  "type": "blood_pressure",
  "value": {
    "systolic": 120,
    "diastolic": 80
  },
  "unit": "mmHg",
  "measuredAt": "2026-11-28T10:00:00+05:30",
  "notes": "Morning reading"
}
```

Supported measurement types:

- `blood_pressure`
- `blood_glucose`
- `heart_rate`
- `weight`
- `temperature`
- `oxygen_saturation`

### GET `/measurements/:measurementId`

Retrieves a specific measurement.

### PATCH `/measurements/:measurementId`

Updates a measurement.

### DELETE `/measurements/:measurementId`

Deletes a measurement.

## 9. Appointment APIs

All endpoints require authentication.

### GET `/appointments`

Retrieves appointments.

Optional query parameters:

- `from`
- `to`
- `status`

### POST `/appointments`

Creates an appointment.

Request:

```json
{
  "title": "General Consultation",
  "doctorName": "Dr. Example",
  "location": "City Hospital",
  "scheduledAt": "2026-12-02T11:00:00+05:30",
  "notes": "Annual check-up"
}
```

### GET `/appointments/:appointmentId`

Retrieves appointment details.

### PATCH `/appointments/:appointmentId`

Updates appointment information or status.

### DELETE `/appointments/:appointmentId`

Deletes an appointment.

## 10. Dashboard API

### GET `/dashboard`

Retrieves aggregated information for the authenticated user's dashboard.

Response:

```json
{
  "data": {
    "medications": {
      "total": 0,
      "takenToday": 0,
      "pendingToday": 0
    },
    "upcomingAppointments": [],
    "recentDocuments": [],
    "recentMeasurements": []
  }
}
```

## 11. AI-Assisted APIs

These endpoints are planned for optional AI-assisted functionality.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/ai/documents/:documentId/summarize` | Generate a document summary |
| POST | `/ai/health-summary` | Summarize selected health records |
| GET | `/ai/consent` | Retrieve AI processing consent |
| PUT | `/ai/consent` | Update AI processing consent |

## 12. Contract Maintenance

This document defines the API interface between the frontend and backend.

Update the relevant endpoint contract whenever an API's request format, response structure, route or behavior changes.

An endpoint should only be described as implemented after its behavior has been verified through testing.