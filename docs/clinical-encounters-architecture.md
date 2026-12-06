# Clinical encounters

## Data model and numbering

`Encounter` is a clinic-owned record linked to one patient and one doctor, and optionally to one appointment. Its `EN-000001` style number comes from an atomic per-clinic `PatientSequence` counter using the independent `encounterNumber` key. A unique partial index permits at most one encounter for an appointment. Patient and doctor timeline indexes sort clinic-scoped history by encounter date.

Encounter creation from an appointment requires an eligible confirmed or completed appointment assigned to the signed-in doctor's linked active Doctor record. Walk-in encounters require an active patient and active PatientDoctorAssignment to that same doctor. Client input never supplies clinic, doctor, actor, status, date, or sequence number.

## Access and finalization

OWNER and MANAGER memberships can read clinic encounter summaries and details. An active DOCTOR membership can read only records for the Doctor record linked to that authenticated User. Only that linked doctor can create, edit, or finalize encounters. Receptionists and staff receive no clinical encounter payload. Every API/page derives identity from the session and scopes records by the authorized clinic.

New records start as `DRAFT`. The treating doctor may save them as `IN_PROGRESS`; only in-progress records can become `FINALIZED`. Finalization is an atomic conditional update. Finalized records cannot be edited, and this phase does not add an amendment workflow. No clinical history, diagnoses, prescriptions, or attachments beyond fields on the encounter are implemented.

## Index deployment

Indexes are declared on the Mongoose schema and applied only through the existing guarded `npm run db:indexes` script on a dedicated development database. The script uses `createIndexes()` and never drops or synchronizes indexes. Production index changes require a reviewed deployment procedure. Database tests use only the explicitly configured `mediflow_test` database.

## Sensitive information

Encounter fields are highly sensitive. API responses use narrow DTOs, disable caching, and never expose internal MongoDB errors. Clinical notes are not sent to client code for users without the required server-side role. This implementation does not establish regulatory compliance or an amendment/audit subsystem.
