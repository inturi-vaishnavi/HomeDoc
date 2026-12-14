# HomeDoc — Product Implementation Tracker

> A living engineering roadmap tracking shipped capabilities, active development, and planned work.

**Project status:** In development  
**Current release:** MVP  
**Active branch:** `feature/homedoc-mvp`

-----

# 1. Platform Foundation

### Infrastructure
- [x] Repository and branch strategy
- [x] Backend project initialization
- [x] TypeScript configuration
- [x] Environment configuration and validation
- [x] Express application and HTTP server
- [x] Centralized error handling
- [x] API routing structure
- [x] Health-check endpoint
- [x] Security headers with Helmet
- [x] CORS configuration
- [x] Request body size limits
- [x] API rate limiting
- [ ] Structured application logging
- [ ] Production startup and graceful shutdown
- [ ] Production configuration validation

### Data Layer
- [x] SQLite database integration
- [x] Reusable database connection
- [x] Foreign key enforcement
- [x] WAL mode and busy timeout
- [x] Versioned SQL migrations
- [x] Initial database schema
- [x] Migration history verification
- [ ] Database integrity test suite
- [ ] Backup and recovery
- [ ] Production migration execution strategy

# 2. Identity & Access Management

### Account Lifecycle
- [x] User registration
- [x] Input validation and normalization
- [x] Duplicate account prevention
- [x] Password hashing with bcrypt
- [x] User login and credential verification
- [x] Logout
- [x] Password change
- [ ] Account deletion

### Session Security
- [x] Cryptographically secure session tokens
- [x] Hashed session token storage
- [x] HTTP-only cookie authentication
- [x] Secure cookie configuration in production
- [x] Session expiration
- [x] Session revocation
- [x] Authentication middleware
- [x] Login rate limiting and abuse protection

### Authorization
- [x] Authenticated user context
- [ ] User-scoped database queries
- [ ] Resource ownership validation
- [ ] Cross-user access prevention
- [ ] Authorization integration tests

### User Preferences
- [x] User profile
- [x] Profile editing
- [ ] Timezone preferences
- [ ] Reminder preferences
- [ ] Language preferences

# 3. Personal Health Dashboard

### Dashboard Experience
- [ ] Personalized dashboard
- [ ] Today's medication overview
- [ ] Taken / pending medication status
- [ ] Upcoming appointments
- [ ] Recent medical documents
- [ ] Health measurement overview
- [ ] Health trend summaries
- [ ] Quick actions
- [ ] Loading, empty and error states

# 4. Medical Records & Document Intelligence

### Database & API Contract Alignment
- [x] Add nullable document title and date metadata columns
- [x] Align planned upload, download, and soft-deletion contracts

### Upload Middleware Foundation
- [x] Single-file staging middleware with bounded multipart input
- [x] Server-generated UUID filenames and declared MIME type filtering
- [x] Request-scoped staged-file cleanup on parser and metadata errors
- [x] Surface cleanup failures while preserving the original error as cause
- [ ] Validate file content using signatures
- [ ] Integrate the middleware into an authenticated, CSRF-protected upload API

### Document Library
- [ ] PDF upload
- [ ] File type and size validation
- [ ] Unique storage filenames
- [ ] Secure document storage
- [ ] Document metadata persistence
- [ ] Document listing and filtering
- [ ] Document details and preview
- [ ] Secure document download
- [ ] Soft deletion
- [ ] File integrity verification
- [ ] User-level document isolation

### Local Document Processing
- [ ] Local PDF text extraction
- [ ] Scanned document detection
- [ ] OCR support
- [ ] Extraction status tracking
- [ ] Extraction failure handling
- [ ] Extraction history

### Structured Information Extraction
- [ ] Prescription information extraction
- [ ] Medication information extraction
- [ ] Diagnostic report information extraction
- [ ] Laboratory result extraction
- [ ] Medical history extraction
- [ ] Structured extraction storage
- [ ] Source document traceability

### Human Review Workflow
- [ ] Extraction review interface
- [ ] Editable extracted information
- [ ] Confirm extracted information
- [ ] Reject extracted information
- [ ] Correct extraction errors
- [ ] Save confirmed information only
- [ ] Preserve extraction provenance

# 5. Medication Management

### Medication Records
- [ ] Add medication
- [ ] Edit medication
- [ ] Delete medication
- [ ] Medication details
- [ ] Dosage and route management
- [ ] Frequency configuration
- [ ] Start and end dates
- [ ] Active, paused and completed states
- [ ] Link medication to source document

### Scheduling & Adherence
- [ ] Multiple daily medication schedules
- [ ] Daily medication overview
- [ ] Mark medication as taken
- [ ] Mark medication as skipped
- [ ] Track missed doses
- [ ] Record actual intake time
- [ ] Prevent duplicate dose logs
- [ ] Medication history
- [ ] Reminder scheduling
- [ ] Reminder preferences
- [ ] Browser notification support

# 6. Health Measurements & Trends

### Measurement Management
- [ ] Blood pressure
- [ ] Blood glucose
- [ ] Heart rate
- [ ] Weight
- [ ] Body temperature
- [ ] Oxygen saturation
- [ ] Manual measurement entry
- [ ] Edit and delete measurements
- [ ] Measurement timestamps
- [ ] Unit validation
- [ ] Source document association
- [ ] Measurement history

### Analytics
- [ ] Measurement trend visualization
- [ ] Date-range filtering
- [ ] Historical comparisons
- [ ] Metric-specific charts
- [ ] Consistent unit handling
- [ ] Source and measurement provenance

# 7. Appointment Management

- [ ] Create appointment
- [ ] Edit appointment
- [ ] Delete appointment
- [ ] Doctor information
- [ ] Hospital information
- [ ] Appointment location
- [ ] Appointment notes
- [ ] Upcoming appointment view
- [ ] Past appointment view
- [ ] Appointment status management
- [ ] Appointment reminders

# 8. AI-Assisted Health Organization

AI capabilities are optional. External processing must require explicit user consent.

### Consent & Processing Controls
- [ ] Per-document AI processing consent
- [ ] Consent persistence
- [ ] Consent revocation
- [ ] Provider and purpose tracking
- [ ] Processing audit trail
- [ ] No external processing without consent

### AI Capabilities
- [ ] AI-assisted document extraction
- [ ] Structured medical information generation
- [ ] Extraction result validation
- [ ] AI-generated health summaries
- [ ] Medical history summaries
- [ ] Doctor-visit preparation
- [ ] Medication information summaries
- [ ] Health measurement trend summaries
- [ ] Clear distinction between extracted and AI-generated information

AI output is informational and must not be presented as a medical diagnosis or prescription.

# 9. Frontend Application

### Application Foundation
- [ ] Frontend initialization
- [ ] Routing
- [ ] API client
- [ ] Authentication state management
- [ ] Reusable component system
- [ ] Form validation
- [ ] Global error handling

### User Experience
- [ ] Registration interface
- [ ] Login interface
- [ ] Dashboard
- [ ] Document library
- [ ] Document upload and review
- [ ] Medication management
- [ ] Medication history
- [ ] Health measurements
- [ ] Health analytics
- [ ] Appointment management
- [ ] User profile
- [ ] Settings
- [ ] Responsive desktop layout
- [ ] Responsive mobile layout
- [ ] Senior-friendly mode
- [ ] Accessibility improvements

# 10. Security, Privacy & Reliability

### Application Security
- [ ] Authentication security review
- [ ] Authorization review
- [ ] User data isolation verification
- [ ] Input validation across APIs
- [ ] File upload security
- [ ] Path traversal protection
- [ ] Rate limiting review
- [ ] Sensitive data redaction in logs
- [ ] Secure production cookies
- [ ] Security headers review

### Data Protection
- [ ] Secure medical document storage
- [ ] Data retention policy
- [ ] Account deletion and data cleanup
- [ ] Data export
- [ ] Audit logging
- [ ] Privacy documentation
- [ ] AI consent enforcement

### Reliability
- [ ] Database integrity tests
- [ ] Error recovery
- [ ] Backup and restoration
- [ ] Failure-state handling
- [ ] Production monitoring
- [ ] Operational logging

# 11. Testing & Quality

### Backend
- [ ] Unit testing
- [x] API integration testing (authentication lifecycle)
- [ ] Database testing
- [x] Authentication testing
- [ ] Authorization testing
- [ ] Document processing testing
- [ ] Medication workflow testing
- [ ] Measurement workflow testing
- [ ] Appointment workflow testing

### Frontend
- [ ] Component testing
- [ ] Form validation testing
- [ ] API integration testing
- [ ] Responsive layout testing
- [ ] Accessibility testing

### End-to-End
- [ ] Registration to logout workflow
- [ ] Document upload to confirmation workflow
- [ ] Medication creation and adherence workflow
- [ ] Measurement entry and visualization workflow
- [ ] Appointment management workflow
- [ ] Cross-user authorization tests

# 12. Release & Deployment

- [ ] Production hosting selection
- [ ] Backend deployment
- [ ] Frontend deployment
- [ ] HTTPS configuration
- [ ] Production database configuration
- [ ] Persistent document storage
- [ ] Environment secret management
- [ ] Database backup strategy
- [ ] Production logging and monitoring
- [ ] Production smoke tests
- [ ] Release documentation

---

## Current Engineering Baseline

| Area | Status |
|---|---|
| Repository and project setup | Implemented |
| Database schema and migrations | Implemented |
| Express backend foundation | Implemented |
| Authentication lifecycle (registration, login, logout, current user) | Implemented |
| Profile editing and password change | Implemented |
| Document upload middleware foundation | Implemented; API integration pending |
| Authorization for application resources | Pending |
| Core application APIs | Pending |
| Frontend | Pending |
| AI capabilities | Pending |
| Production deployment | Pending |

-----

## Maintenance

- Update this tracker as capabilities are implemented.
- Check off features only after relevant verification.
- Keep this document aligned with the actual codebase.
- Record implementation decisions in `architecture.md` or the relevant technical document.
- Record milestone history in `activitylog.md`.
- Keep API contracts, privacy requirements and threat models synchronized with implementation.
