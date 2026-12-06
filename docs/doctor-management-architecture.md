# Doctor management architecture

## Routes

- `/clinic/[clinicId]/doctors`: clinic-scoped directory with database pagination, escaped search, and status filtering.
- `/clinic/[clinicId]/doctors/new`: doctor registration.
- `/clinic/[clinicId]/doctors/[doctorId]`: doctor profile and status control.
- `/clinic/[clinicId]/doctors/[doctorId]/edit`: doctor editing.
- `/api/clinic/[clinicId]/doctors`: list and register.
- `/api/clinic/[clinicId]/doctors/[doctorId]`: read, edit, and status change.

## Roles and tenant boundaries

The existing clinic session and membership checks are reused. Only OWNER and MANAGER may create, edit, associate User accounts, or change doctor status. DOCTOR and RECEPTIONIST can read the directory and profiles; STAFF is denied. Clinic IDs are tenant selectors only. Every doctor query includes the authorized clinic, and cross-clinic doctor IDs return not found.

## Doctor records and numbering

A Doctor is a professional record independent from a global User. Doctor records have required contact and professional information, optional license and biography, ACTIVE/INACTIVE state, and creator/updater references. Email, phone, and license number are not globally unique. There is no schedule, appointment, or consultation data in this model.

The existing `PatientSequence` collection uses separate `patientNumber` and `doctorNumber` keys within each clinic. An atomic `$inc` issues identifiers such as `DR-000001`, with a unique `{ clinic, doctorNumber }` index as a final guard. Gaps after failed registrations are acceptable; numbers are never reused or changed.

## Existing User association

The optional form accepts an email address, never a browser-supplied User ID. The server resolves it to an existing active User and verifies an ACTIVE DOCTOR membership in the same clinic. It does not create or modify Users or memberships, change platform roles, or grant login access. A partial unique `{ clinic, user }` index prevents one User from linking to multiple Doctor records in a clinic. The read API exposes only whether the linked account currently has an active User and doctor membership; manager-only edit UI can resolve the email for editing.

## Index deployment

Doctor indexes are declared in the schema and applied by the existing guarded `npm run db:indexes` command to dedicated development/test databases. Production uses `autoIndex: false`; never call `syncIndexes()` or drop indexes automatically. Doctor integration scenarios use only the explicitly configured `MONGODB_TEST_URI` targeting `mediflow_test`.
