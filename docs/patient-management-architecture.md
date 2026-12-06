# Patient management architecture

## Routes and access

- `/clinic/[clinicId]/patients`: server-rendered clinic directory with safe search, status filters, and pagination.
- `/clinic/[clinicId]/patients/new`: patient registration.
- `/clinic/[clinicId]/patients/[patientId]`: patient profile and lifecycle control.
- `/clinic/[clinicId]/patients/[patientId]/edit`: patient editing.
- `/clinic`: authenticated clinic picker based only on the current user's active memberships.
- `/api/clinic/[clinicId]/patients`: list and create.
- `/api/clinic/[clinicId]/patients/[patientId]`: read, edit, and status change.

The clinic picker queries ACTIVE memberships for the authenticated user and links only to active clinics. The clinic ID selects a tenant but never grants access. Pages and API handlers verify the signed-in user through the existing session system, find an ACTIVE Membership for that exact clinic, and require OWNER, MANAGER, DOCTOR, or RECEPTIONIST. STAFF is denied by default. The clinic must also be active. Every patient query includes the authorized clinic, and a cross-clinic patient lookup returns the same not-found response as a missing patient. Ordinary account sign-in opens the clinic picker; platform administrators continue to their existing dashboard.

## Patient data

Patients are clinic-specific records, not global identities. They contain a clinic reference, immutable clinic-local patient number, name, contact phone, optional email/date of birth/gender/address/emergency contact, status, and creator/updater references. Email and phone are not unique. No credentials or clinical history are stored.

`PatientSequence` maintains one atomic counter per clinic. It produces IDs such as `PT-000001` without scanning records; a failed registration may leave a gap. The patient collection enforces unique `{ clinic, patientNumber }`. Directory reads use a clinic-scoped database filter, count, sort, skip, and limit. Search literals are escaped before building regex conditions.

Patient status is ACTIVE or INACTIVE. Deactivation preserves the record; no delete operation exists. The current phase does not add appointment, billing, or clinical-record behavior.

## Index deployment

The Patient and PatientSequence schemas declare their indexes and keep the shared Mongo connection's `autoIndex: false` behavior. Use the existing guarded `npm run db:indexes` against a dedicated development database to apply them locally. Never use `syncIndexes()` or destructive index changes in production; production index rollout requires review and an explicit deployment procedure. Patient integration tests use only `MONGODB_TEST_URI` for `mediflow_test`.
