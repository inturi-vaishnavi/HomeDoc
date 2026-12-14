# HomeDoc — System Architecture

## 1. Overview

HomeDoc is a personal health record and medication management application.

It follows a modular client-server architecture. The frontend communicates with a REST API, while the backend manages application logic, database operations and document processing.

AI-assisted capabilities are planned as optional extensions rather than dependencies of the core application.

## 2. Technology Stack

| Layer | Technology | Status |
|---|---|---|
| Frontend | React, TypeScript, Vite | Planned |
| Backend | Node.js, Express 5 | Initialized |
| Programming language | TypeScript | Configured |
| Database | SQLite | Implemented |
| Database driver | better-sqlite3 | Implemented |
| Validation | Zod | Dependency installed |
| Authentication | bcryptjs, session-based authentication, auth routes, session middleware, and profile/password management | Implemented |
| AI integration | To be evaluated | Planned |

## 3. High-Level Architecture

```mermaid
flowchart TD
    U[User] --> FE[Frontend - React]
    FE --> API[REST API - Express]
    API --> MW[Middleware]
    MW --> MOD[Application Modules]
    MOD --> DB[(SQLite Database)]
    MOD --> FS[Document Storage]
    MOD -. Optional .-> AI[AI Processing Service]
```

### Component responsibilities

| Component | Responsibility |
|---|---|
| Frontend | User interface and interaction |
| REST API | Handles client requests |
| Middleware | Request processing and shared application logic |
| Application modules | Feature-specific business logic |
| Database | Persistent application records |
| Document storage | Uploaded medical files |
| AI service | Optional document processing and summarization |

## 4. Backend Structure

The backend uses a modular directory structure.

```text
backend/
├── src/
│   ├── config/
│   ├── database/
│   │   ├── migrations/
│   │   ├── connection.ts
│   │   └── migrate.ts
│   ├── middleware/
│   ├── modules/
│   ├── routes/
│   ├── utils/
│   ├── app.ts
│   └── server.ts
├── package.json
└── tsconfig.json
```

### Directory responsibilities

- `config/` — Application configuration.
- `database/` — Database connection and migrations.
- `middleware/` — Shared request-processing components.
- `modules/` — Feature-specific application logic.
- `routes/` — API route definitions.
- `utils/` — Shared utilities.
- `app.ts` — Express application setup.
- `server.ts` — Server initialization.

Feature-specific modules will be developed incrementally.

## 5. Database Architecture

HomeDoc uses SQLite with `better-sqlite3`.

Database schema changes are maintained through version-controlled SQL migrations. The migration runner records successfully applied migrations in `schema_migrations`.

### Current database schema

| Table | Purpose |
|---|---|
| `users` | User accounts |
| `sessions` | Session records |
| `user_preferences` | User preferences |
| `medical_documents` | Medical document metadata |
| `document_extractions` | Document extraction records |
| `medications` | Medication records |
| `medication_logs` | Medication activity |
| `health_measurements` | Health measurement records |
| `appointments` | Appointment records |
| `audit_logs` | Audit events |
| `schema_migrations` | Migration history |

**Database foundation:** All ten application migrations have been applied and verified.

### Data relationships

- A user can own multiple medical documents.
- A document can have associated extraction records.
- A user can maintain multiple medications.
- A medication can have multiple activity logs.
- A user can record multiple health measurements.
- A user can maintain multiple appointments.
- Session and preference records are associated with individual users.

## 6. Application Modules

The backend is organized around these functional modules:

| Module | Responsibility |
|---|---|
| Authentication | Account registration, login and sessions |
| User Management | Profiles and preferences |
| Documents | Medical document storage and organization |
| Document Processing | Text extraction and structured information |
| Medications | Medication schedules and activity history |
| Health Tracking | Measurement records and historical trends |
| Appointments | Appointment scheduling and management |
| Dashboard | Aggregated overview of user records |
| AI Services | Optional AI-assisted processing |

These describe the intended module boundaries; not all modules have been implemented.

## 7. Data Flow

### 7.1 Standard API request

1. The user interacts with the frontend.
2. The frontend sends an HTTP request to the backend.
3. Express routes the request to the appropriate handler.
4. Middleware processes the request.
5. The relevant application module executes its logic.
6. Database operations are performed where required.
7. The backend returns a response to the frontend.

### 7.2 Medical document processing

The planned document workflow is:

1. The user uploads a medical document.
2. The backend validates and stores the file.
3. Document metadata is recorded in SQLite.
4. Text is extracted locally where possible.
5. Optional AI processing is performed only when authorized.
6. Extracted information is presented for user review.
7. Confirmed information can be saved to the appropriate records.

Document storage and AI processing are planned components.

## 8. Frontend Architecture

The frontend is planned using React, TypeScript and Vite.

It will communicate with the backend through REST APIs and provide interfaces for:

- Authentication and account management.
- Personal health dashboard.
- Medical document management.
- Medication management.
- Health measurements and trends.
- Appointment management.
- AI-assisted health organization.

The frontend has not yet been initialized.

## 9. Architectural Decisions

| Decision | Rationale |
|---|---|
| Modular backend | Separates feature logic and supports incremental development |
| REST API | Provides a clear interface between frontend and backend |
| SQLite | Provides a lightweight relational database for the current development stage |
| Versioned SQL migrations | Makes database changes reproducible |
| TypeScript | Adds static type checking across the application |
| Separate document storage | Keeps uploaded files separate from relational records |
| Optional AI integration | Keeps core functionality independent of external AI services |

