# HomeDoc — Privacy & Data Governance

## 1. Purpose

This document defines how HomeDoc collects, uses, shares, retains and manages personal information.

It is an internal product and engineering policy, not a published legal privacy notice.

## 2. Data Categories

HomeDoc may process the following information:

| Category | Examples | Purpose |
|---|---|---|
| Account information | Name, email | Account management |
| Preferences | Timezone, notification settings | Personalization |
| Medical documents | Prescriptions, lab reports, medical PDFs | Record organization |
| Medication records | Names, dosages, schedules | Medication management |
| Medication history | Taken, skipped, missed entries | Activity tracking |
| Health measurements | Blood pressure, glucose, weight | Health tracking |
| Appointments | Doctor, location, date, notes | Appointment management |
| AI-generated content | Extracted fields, summaries | Information organization |

Only information necessary for the application's intended functionality should be collected.

## 3. Data Usage

Information provided to HomeDoc must be used for clearly defined purposes.

- Account information supports account identification and management.
- Medical documents support personal health record organization.
- Medication information supports schedule management and activity tracking.
- Health measurements support historical tracking and visualization.
- Appointment information supports appointment organization.
- AI-generated content supports optional document processing and health record summaries.

Personal information must not be repurposed for unrelated activities without appropriate disclosure and authorization.

## 4. Data Storage

HomeDoc uses SQLite for structured application records.

Medical documents are intended to be stored separately from the relational database, with their metadata and references maintained in the database.

The following storage decisions apply:

- Medical documents must remain private.
- Uploaded files must not be publicly accessible.
- Database records and uploaded documents must not be included in public source-code repositories.
- Retention and deletion rules must apply to both original documents and information derived from them.

Detailed infrastructure and component design is documented in `architecture.md`.

## 5. AI Processing and Consent

AI-assisted functionality is optional and must not be required for core HomeDoc features.

HomeDoc distinguishes between local processing and processing performed by external AI providers.

### 5.1 Consent

Before sending medical documents or health information to an external AI service, users must be informed of:

- What information will be processed.
- The purpose of processing.
- Which external service may receive the information.
- Relevant data handling and retention considerations.

Explicit user consent must be obtained before external processing.

Users must be able to decline without losing access to core application functionality.

### 5.2 User Control

- AI processing must not occur silently.
- Users should be able to review generated information.
- Extracted information must be editable before confirmation.
- AI-generated content must remain distinguishable from user-confirmed records.
- AI output must not be presented as a medical diagnosis or prescription.

### 5.3 Consent Records

Consent records should capture:

- User identifier.
- Processing purpose.
- Consent decision.
- Timestamp.
- Applicable consent or policy version.

Withdrawing consent must prevent future processing covered by that consent.

Withdrawal does not automatically reverse processing that has already occurred.

## 6. Third-Party Data Sharing

External services may be introduced for optional features such as AI-assisted document processing.

Before integrating a third-party provider, evaluate:

- Information shared with the provider.
- Purpose of data sharing.
- Processing location.
- Data retention practices.
- Whether submitted information is used for model training.
- Available deletion and data-processing controls.

Only the information necessary for the requested operation should be shared.

HomeDoc must not sell users' personal or medical information.

## 7. Data Retention and Deletion

HomeDoc should retain personal information only for as long as necessary to provide its functionality or meet applicable obligations.

Planned user controls include:

- Viewing stored information.
- Correcting personal information.
- Deleting individual records.
- Deleting uploaded documents.
- Managing AI processing consent.
- Requesting account deletion.

Deletion workflows must account for:

- Original uploaded documents.
- Associated metadata.
- Extracted information.
- Related application records.
- Backups and retained audit information.

Retention periods, backup deletion procedures and exceptions must be defined before production release.

## 8. Notifications

Medication and appointment notifications should reveal only the information necessary to communicate the reminder.

Users should be able to:

- Enable or disable notifications.
- Configure notification preferences.
- Control how much information appears in notification previews.

Sensitive medical details should not be unnecessarily exposed on lock screens or shared devices.

## 9. User Data Rights

HomeDoc should provide appropriate mechanisms for users to:

- Access their stored personal information.
- Correct inaccurate information.
- Delete eligible records.
- Manage optional processing consent.
- Request account deletion.

The scope and implementation of these controls must be reviewed against applicable legal requirements before production release.

## 10. Compliance Considerations

Before public release, HomeDoc must evaluate applicable data protection and privacy requirements, including relevant Indian data protection legislation and rules and requirements in other regions where the application is offered.

This document does not establish regulatory compliance or constitute legal advice.

A formal legal review is required before production deployment.

## 11. Policy Maintenance

Review this document whenever changes affect:

- Categories of information collected.
- Data usage or sharing.
- External service integrations.
- AI processing and consent.
- Data retention or deletion.
- User data rights.

The policy should reflect actual application behavior rather than planned functionality alone.