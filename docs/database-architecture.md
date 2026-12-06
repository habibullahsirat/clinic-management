# Database architecture

MediFlow uses one shared MongoDB database through Mongoose. Clinic-owned records carry a clinic reference and are accessed through active server-verified membership. Appointment scheduling adds transactional time-slot reservations to coordinate concurrent bookings.

## Connection lifecycle

`lib/mongodb.ts` reads `MONGODB_URI` through the server-only helper in `lib/env.ts`. The helper validates the URI scheme and required hostname only when a database operation asks for a connection, so public routes do not depend on database configuration. A pending connection promise and a connected instance are cached on `globalThis` to survive development hot reload and to coalesce concurrent connection requests.

The MongoDB connection uses a maximum pool size of 10 and the driver's 30-second connect/server-selection timeouts. Connection errors are mapped to sanitized `DatabaseError` messages; raw driver errors and connection strings are not returned to callers or printed by the verification scripts. Automatic index creation is disabled for the shared connection.

## User, Clinic, Membership, Invitation, and Session relationships

- **User** is a global identity. Email is trimmed and lowercased, indexed uniquely, and `passwordHash` is excluded from query selection, `toJSON()`, and `toObject()` output. `platformRole` distinguishes platform administrators from ordinary users; clinic ownership does not grant platform privileges.
- **Clinic** represents a tenant. It stores contact details, a structured address, timezone, currency, active state, and a small typed settings object for future clinic-specific preferences. Its normalized slug has a unique index.
- **Membership** is a separate join collection with required ObjectId references to User and Clinic. It stores the user's role and status within that clinic. This supports users belonging to multiple clinics with different roles per clinic.
- **ClinicInvitation** stores the normalized invited email, clinic reference, OWNER-only role, a SHA-256 token hash, expiry and lifecycle state, delivery state, and the creating platform administrator. The raw token exists only while constructing/sending the invitation and is never persisted or included in API responses. Invitation acceptance creates the User (if needed), ACTIVE OWNER Membership, and accepted state in one transaction.

Membership does not embed or duplicate user/clinic documents. Future authorization must derive clinic access from a verified server-side identity and a Membership record. Client-supplied clinic IDs are selectors only; they never grant access.

**Session** stores a user's reference, the SHA-256 hash of a random session token, fixed expiration, and last activity. Raw tokens are only issued in HttpOnly cookies and are never persisted. **LoginAttempt** stores HMAC-keyed throttle buckets rather than email/IP values. See [authentication-architecture.md](authentication-architecture.md) for session, role, cookie, and throttling details.

## Tenant isolation principles

User documents are global and are not clinic-owned. Every future clinic-owned document must include a required clinic reference. Every read, write, update, delete, search, export, and nested-record query must include the clinic scope authorized for the signed-in user. ObjectId unpredictability is not an authorization check. The current models do not contain business data or operations.

## Indexing strategy

The schemas declare these indexes:

| Collection | Index | Purpose |
| --- | --- | --- |
| patients | `{ clinic: 1, patientNumber: 1 }`, unique | Clinic-local patient number uniqueness |
| patients | `{ clinic: 1, status: 1, createdAt: -1, _id: -1 }` | Clinic directory status filter and stable recency ordering |
| patients | `{ clinic: 1, createdAt: -1, _id: -1 }` | Unfiltered clinic directory stable ordering |
| patients | `{ clinic: 1, firstName: 1, lastName: 1 }` | Clinic-scoped name lookup |
| patients | `{ clinic: 1, contactPhone: 1 }` | Clinic-scoped phone lookup; values are not unique |
| patients | `{ clinic: 1, email: 1 }` | Clinic-scoped email lookup; values are not unique |
| patientSequences | `{ clinic: 1, key: 1 }`, unique | Atomic per-clinic patient-number counter |
| doctors | `{ clinic: 1, doctorNumber: 1 }`, unique | Clinic-local doctor-number uniqueness |
| doctors | `{ clinic: 1, status: 1, createdAt: -1, _id: -1 }` | Status-filtered, stable doctor listing |
| doctors | `{ clinic: 1, createdAt: -1, _id: -1 }` | Unfiltered stable doctor listing |
| doctors | `{ clinic: 1, firstName: 1, lastName: 1 }` | Clinic-scoped name lookup |
| doctors | `{ clinic: 1, specialization: 1 }` | Clinic-scoped specialization lookup |
| doctors | `{ clinic: 1, email: 1 }` | Clinic-scoped email lookup; values are not unique |
| doctors | `{ clinic: 1, user: 1 }`, unique when user is set | One linked User per clinic |
| users | `{ email: 1 }`, unique | One global identity per normalized email |
| clinics | `{ slug: 1 }`, unique | Stable, globally unique clinic address |
| clinics | `{ name: "text", slug: "text" }` | Token-based name/slug search for server-paginated clinic listings |
| clinics | `{ isActive: 1, createdAt: -1 }` | Status-filtered clinic listing |
| clinics | `{ createdAt: -1, _id: -1 }` | Stable server-side clinic pagination |
| memberships | `{ user: 1, clinic: 1 }`, unique | One membership per user and clinic pair |
| memberships | `{ clinic: 1, status: 1 }` | Find memberships for a clinic by status |
| memberships | `{ user: 1, status: 1 }` | Find a user's memberships by status |
| sessions | `{ tokenHash: 1 }`, unique | Resolve an opaque session token without storing it |
| sessions | `{ user: 1 }` | Find/revoke a user's sessions |
| sessions | `{ expiresAt: 1 }`, TTL | Asynchronous cleanup of expired session documents |
| loginAttempts | `{ bucketHash: 1 }`, unique | Atomic keyed throttle bucket updates |
| loginAttempts | `{ expiresAt: 1 }`, TTL | Cleanup of expired throttle state |
| clinicInvitations | `{ tokenHash: 1 }`, unique | Resolve an unguessable invitation token without storing it |
| clinicInvitations | `{ clinic: 1, status: 1 }`, unique for `PENDING` | Enforce at most one pending initial-owner invitation per clinic |
| clinicInvitations | `{ clinic: 1, email: 1, status: 1 }` | Clinic/email invitation lookup |
| clinicInvitations | `{ clinic: 1, status: 1, expiresAt: 1 }` | Clinic invitation lifecycle and expiry queries |
| clinicInvitations | `{ email: 1, status: 1, expiresAt: 1 }` | Invitation lookup for a normalized account email |
| appointments | `{ clinic: 1, appointmentNumber: 1 }`, unique | Clinic-local appointment numbering |
| appointments | `{ clinic: 1, startAt: 1 }`, `{ clinic: 1, doctor: 1, startAt: 1 }`, `{ clinic: 1, patient: 1, startAt: 1 }`, `{ clinic: 1, status: 1, startAt: 1 }` | Clinic, provider/patient, and status calendar lookups |
| doctorAvailabilities | `{ clinic: 1, doctor: 1 }`, unique | One weekly availability record per clinic doctor |
| appointmentSlots | `{ clinic: 1, resourceType: 1, resourceId: 1, slotAt: 1 }`, unique for active rows | Concurrency-safe reservation lock for patient and doctor time slots |
| appointmentSlots | `{ appointment: 1, active: 1 }` | Release reservations when appointment status changes or appointment is rescheduled |
| encounters | `{ clinic: 1, encounterNumber: 1 }`, unique | Clinic-local encounter number |
| encounters | `{ clinic: 1, patient: 1, encounterDate: -1, _id: -1 }` | Patient clinical timeline |
| encounters | `{ clinic: 1, doctor: 1, encounterDate: -1, _id: -1 }` | Treating doctor's clinical timeline |
| encounters | `{ clinic: 1, appointment: 1 }`, unique when appointment is an ObjectId | One encounter per appointment |
| encounters | `{ clinic: 1, status: 1, encounterDate: -1 }` | Encounter state and date filters |

Automatic index creation is disabled by `lib/mongodb.ts`. For a database whose name ends with `dev`, `development`, `test`, or `testing`, `npm run db:indexes` explicitly calls Mongoose `createIndexes()` for declared identity, clinic, patient, doctor, assignment, availability, appointment, reservation, and encounter models. The command refuses production mode and other database names. It creates declared indexes and never drops existing ones. Run it for a dedicated development database before provisioning clinics or enabling bookings. Production index rollout must be reviewed and applied through the deployment procedure; never run the development script against production.

Clinic invitation expiry is checked by application queries. Pending, accepted, and revoked invitation records are not TTL-deleted, so status history remains available and expired tokens remain unusable even before an administrator replaces or revokes the pending record.

Production uses `autoIndex: false`; index changes must be reviewed and applied through a controlled deployment procedure after checking for conflicting data and existing index definitions. Do not use `syncIndexes()` or automatic index drops in production.

## Future collection conventions

- Put Mongoose schemas and models in `lib/models/`, with one readable model per file and exports collected in `lib/models/index.ts` where useful.
- Check `mongoose.models` before compiling a model to make hot reload safe.
- Give every clinic-owned document a required `clinic` ObjectId reference and add compound indexes that begin with the clinic scope for common access patterns.
- Keep documents bounded. Use references for independent entities and avoid embedding high-growth histories or cross-tenant records.
- Add server-side data-access functions only when a concrete workflow needs them. Keep authorization and clinic scoping together at the server boundary.

## Patient records

`Patient` is clinic-owned and includes a required immutable clinic reference, clinic-local patient number, contact/demographic fields, ACTIVE/INACTIVE state, and creator/updater references. The same person may have separate Patient documents at different clinics. Do not add clinical history or credentials to this collection. Patient access is derived from a verified session and an ACTIVE Membership for the route's clinic; OWNER, MANAGER, DOCTOR, and RECEPTIONIST can manage records. STAFF is denied by default until a more detailed permission policy exists. Every patient query includes the authorized clinic, including lookup by patient ID.

`PatientSequence` atomically increments a counter keyed by both clinic and record type. Patient numbers (`PT-000001`), doctor numbers (`DR-000001`), appointment numbers (`AP-000001`), and encounter numbers (`EN-000001`) use separate keys and never share sequences. Numbers are immutable and unique within their clinic and collection. Failed registrations can consume a number; gaps are expected and prevent unsafe count-based reuse.

Clinical encounters and their access policy are documented in [clinical-encounters-architecture.md](./clinical-encounters-architecture.md).

## Local development and verification

Store the Atlas URI in the ignored `.env.local` file as `MONGODB_URI=...`. Use a database such as `mediflow_dev`; never place credentials in source control. `npm run db:verify` checks the connection with a read-only ping and reports the database name, connection state, and in-memory model/collection registrations. It refuses production mode and database names without an explicit development/test suffix. It does not expose a public API endpoint.

`npm test` runs unit tests without a database connection. Clinic/authentication integration tests require `MONGODB_TEST_URI` targeting exactly `mediflow_test`; they never fall back to the development URI.

## References

- [Mongoose connections](https://mongoosejs.com/docs/connections.html)
- [Mongoose TypeScript schemas](https://mongoosejs.com/docs/typescript/schemas.html)
- [Mongoose indexes in production](https://mongoosejs.com/docs/production/indexes.html)
- [MongoDB Atlas application connections](https://www.mongodb.com/docs/atlas/driver-connection/)
- [MongoDB Atlas IP access lists](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
- [Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables)
- [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers)
