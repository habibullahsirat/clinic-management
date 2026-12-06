# Patient–doctor assignments

Assignments are independent `PatientDoctorAssignment` documents. Each record stores one clinic, patient, doctor, assigning user, assignment time, and ACTIVE/INACTIVE state. Patient and doctor references are immutable, and their clinic ownership is verified before creation. Both records must be active to start an assignment.

The partial unique index on `{ clinic, patient, doctor }` applies only to ACTIVE records. It prevents concurrent duplicate active assignments while allowing an inactive historical assignment followed by a new assignment. Patient and doctor history indexes sort by assignment time. Deactivation records the acting user and timestamp; assignments are never deleted.

OWNER and MANAGER can assign and deactivate. DOCTOR and RECEPTIONIST can read histories; a DOCTOR is limited to assignments involving the Doctor record linked to their authenticated User. STAFF and inactive memberships are denied. Reads and mutations always include the route clinic, which is independently authorized from the session membership. Contact details are omitted from the doctor-side patient history.

Apply the new indexes with `npm run db:indexes` against the guarded development or test database. The application has automatic index creation disabled; production index deployment requires a reviewed migration procedure.
