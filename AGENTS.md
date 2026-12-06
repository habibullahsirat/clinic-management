# MediFlow Project Guide

## Project overview

MediFlow is a multi-tenant clinic healthcare management SaaS application being built in sequential phases. The repository contains completed Phases 1-9 and implements later phases only when the user explicitly requests them. It is not production-ready and must not be presented as a functioning healthcare system. Do not implement future-phase features unless the user explicitly asks for that phase.

## Mandatory technology stack

- Next.js App Router with React Server Components by default
- React and strict TypeScript
- Tailwind CSS utilities in TSX
- MongoDB Atlas with Mongoose for server-side persistence
- SWR only for client-side revalidation where needed
- shadcn/ui primitives in `components/ui/`
- Lucide React icons and Sonner notifications
- npm, ESLint, and Next.js Turbopack development server

Use current official documentation when implementing or upgrading framework features. Keep dependencies current and compatible; do not add a dependency when the platform or existing stack is sufficient.

## Prohibited technologies

Never introduce PostgreSQL, Prisma, Zod, Supabase, Docker, Redis, GraphQL, Redux, React Query/TanStack Query, Express.js, a separate backend framework, unnecessary state-management libraries, or unnecessary abstraction frameworks. Backend functionality belongs in Next.js Route Handlers and server-side application logic.

## Folder conventions

- `app/`: routes, layouts, loading/error boundaries, and Route Handlers. Keep route-specific UI in route files only when it is not reusable.
- `app/admin/`: administrative routes. Keep business logic out of the route tree.
- `components/`: reusable UI outside `app/`, organized by business area; `components/ui/` is reserved for shadcn/ui components.
- `lib/DataFetch/`: shared SWR fetchers and client data-fetching utilities. Preserve the exact capitalization.
- `lib/models/`: Mongoose schemas and models, organized one per file.
- `scripts/`: small local maintenance and verification scripts. Database scripts must be guarded against production targets.
- `tests/`: lightweight unit tests that do not require a live or production database.
- `lib/auth/`: server-only authentication, session, cookie, throttling, and authorization helpers.
- `lib/utils/`: small, general-purpose utilities.
- `lib/constants/`: shared constants.
- `hooks/`: reusable client-side React hooks only.
- `types/`: shared application types.
- `docs/`: maintained project documentation.

Do not add empty placeholder modules, fake APIs, or folders without a real use. Add structure as implementation requires it.

## TypeScript standards

- Keep strict mode enabled and preserve useful compiler checks.
- Avoid `any`, unsafe casts, suppression directives, and broad lint suppressions.
- Use explicit shared types where they improve clarity; prefer inference for local values.
- Validate untrusted input at the server boundary using straightforward, approved techniques. Do not add Zod.
- Keep API and database types distinct where their shapes differ.

## Next.js App Router conventions

- Use `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, and `route.ts` according to their framework roles.
- Preserve server rendering for initial requests. Do not make a route a Client Component without a specific interactive requirement.
- Keep secrets and privileged data access on the server.
- Use metadata APIs for page titles and descriptions.
- Use Route Handlers for HTTP APIs; do not create a separate backend service.

## Server and Client Components

- Server Components are the default and should handle initial data loading and server-only work.
- Add `"use client"` only for browser APIs, state, event handlers, or client-only libraries.
- Keep client component boundaries small and pass serializable props across them.
- Never use client-side authorization as the only security control.

## Tailwind CSS and UI

- Use Tailwind utility classes directly in TSX for component styling.
- Keep global CSS limited to Tailwind imports, theme/font variables, normalization, and minimal global rules.
- Do not use inline style attributes as a replacement for utility classes.
- Build accessible, responsive interfaces with visible focus states, semantic HTML, and adequate contrast.
- Add shadcn/ui components only when a real page needs them; do not install the full component catalog.

## API development

- Implement endpoints as Next.js Route Handlers under `app/api/`.
- Authenticate and authorize every protected endpoint on the server.
- Validate request bodies, query parameters, and route parameters before use.
- Return deliberate HTTP statuses and consistent, non-sensitive error responses.
- Do not leak stack traces, credentials, patient data, or internal implementation details to clients.
- Avoid creating endpoints without a concrete product requirement.

## MongoDB and Mongoose

- Use MongoDB Atlas and Mongoose only; never add Prisma, PostgreSQL, or Supabase.
- Use `lib/mongodb.ts` for a server-only cached connection. Call it only from server code when database functionality is actually needed; public pages must still render when `MONGODB_URI` is unset.
- Read configuration through the server-only helper in `lib/env.ts`. Never log connection strings or credentials.
- Keep connection handling reusable across development reloads and avoid opening a new connection for each request.
- Define schemas with explicit types, validation, indexes, and timestamps where appropriate. Reuse models from `lib/models/` and check `mongoose.models` before compiling a model.
- User records are global identities; clinic access comes from Membership records. Clinic-owned records in future phases require a clinic reference and every query must scope to an authorized clinic.
- Keep automatic index creation disabled in the shared connection utility. Use the guarded `npm run db:indexes` command only against a dedicated development/test database. Never call `syncIndexes()` or drop indexes automatically in production. Production index changes require a reviewed, explicit deployment procedure.
- Use `npm run db:verify` only for a dedicated development/test database. It is a local script, not an unauthenticated health endpoint.
- Never connect to the database during module import or client rendering.
- Design indexes and queries around tenant scoping and least data exposure.

## Database tests

- Run `npm test` for isolated schema, index-definition, ObjectId, error-sanitization, model-registration, and connection-cache tests.
- Unit tests must not connect to any live database. Integration tests require a dedicated test database and must never target production.
- Clinic integration tests must use the explicitly configured `MONGODB_TEST_URI` for `mediflow_test`, clear EmailJS credentials, and clean only their unique fixture IDs/prefix.
- Do not claim database connectivity was verified unless `npm run db:verify` completed against a dedicated development/test target.

## Authentication implementation

- Use first-party Next.js Route Handlers, Mongoose, `bcryptjs`, Node crypto, and the async Next.js cookies API. Do not add authentication frameworks, JWT frameworks, Redis, or schema validation packages.
- Store only bcrypt password hashes and SHA-256 session-token hashes. Session cookies must be HttpOnly, SameSite=Lax, Path `/`, Secure in production, and have a fixed seven-day lifetime. Check database expiry on each authenticated request; TTL indexes are cleanup only.
- Return safe DTOs, never Mongoose user documents or credential fields. Use generic login failure messages and sanitized error responses. Never log passwords, password hashes, raw tokens, or database URIs.
- Validate Origin for state-changing cookie-authenticated requests against `NEXT_PUBLIC_APP_URL`. Every protected API endpoint and server page independently enforces server-side authentication and authorization.
- Platform administrator permission comes only from `User.platformRole`. Clinic permissions come only from a verified user and an ACTIVE Membership query; reject INVITED and SUSPENDED memberships. Clinic OWNER does not imply platform administrator.
- Login throttling uses persistent MongoDB state with keyed identifiers. Keep limits and proxy trust assumptions documented. Do not use process-local rate limits as the only control.
- Initial administrator creation is a local interactive CLI only. There is no public registration. Never embed credentials or silently promote an existing user.
- The administrator bootstrap CLI must reject production and non-development database targets. Authentication tests must not use production or the development database. Integration tests require a separately configured, explicitly verified `MONGODB_TEST_URI` targeting `mediflow_test`; never fall back to `MONGODB_URI`.

## Authentication, authorization, and tenant isolation

- Treat authentication and authorization as server-side requirements for every protected page, action, and API endpoint.
- Derive the acting user and permitted clinic scope from a verified server-side identity and authorization policy.
- Never trust clinic IDs or roles supplied by a client without checking them against the authenticated user.
- Every clinic-owned database read, write, update, and delete must enforce tenant isolation in the query or a verified equivalent server-side policy.
- Prevent cross-clinic object access, including through nested records, exports, search, and background work.
- Deny access by default and grant only the permissions required for the operation.
- Never expose secrets through `NEXT_PUBLIC_*`; only public, non-sensitive configuration may use that prefix.

## Platform admin dashboard

- Keep `/admin/*` routes behind the server-side platform-admin gate. Dashboard pages that load privileged data must also authorize before querying it.
- Dashboard APIs must independently call the existing platform-admin authorization helper and return safe DTOs only.
- Platform overview metrics may use efficient aggregate/count queries, but must not load or expose individual account, clinic, or membership records.
- The Clinics navigation item is implemented and points to `/admin/clinics`; keep other unfinished module links disabled or omitted.
- Use Server Components for initial dashboard data and SWR only for client-side revalidation. Hide stale privileged metrics when a revalidation request reports expired authentication or forbidden access.
- Do not fabricate chart series, activity, patients, appointments, revenue, or historical trends.
- Keep admin navigation for unimplemented modules disabled and clearly labeled as coming soon, or omit it.
- Preserve the existing auth gate, session, Origin protection, and logout endpoint when changing the admin shell.

## Clinic management and invitations

- Platform clinic management pages and APIs must independently authorize with the existing platform-admin helper. Never trust client-supplied roles, users, owner IDs, or clinic ownership.
- Clinic and initial-owner invitation creation, plus invitation acceptance, use MongoDB transactions. A replica-set-capable MongoDB deployment is required.
- The Clinic model's `isActive` field is the lifecycle state. Deactivation preserves records and blocks owner invitation creation/acceptance.
- Initial invitation role is fixed to `OWNER`; account creation assigns `User.platformRole: USER`. Clinic ownership never grants platform administration.
- Persist only a cryptographic token hash. Do not expose or log the raw invitation token or acceptance URL. Enforce expiration in each application query; TTL cleanup is not authorization.
- Invitation acceptance for an existing account requires a verified session with the invited normalized email. Create user, membership, and accepted state atomically; reject duplicate acceptance and existing clinic memberships.
- EmailJS invitation delivery uses the official `@emailjs/nodejs` SDK from a server-only module and requires `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, and `EMAILJS_PRIVATE_KEY`; none is public configuration. Email failure must be visible and recoverable through revocation/re-invitation, never through displaying or logging the token.
- Clinic list search, pagination, and filtering belong in MongoDB queries. Keep clinic data output limited to fields required by list/detail UI.
- Add declared indexes to the guarded development index script; never auto-create/drop production indexes. Run integration tests only with the explicit `MONGODB_TEST_URI` for `mediflow_test`.

## Patient management

- Patient records are clinic-owned, never global identities. Each patient requires an immutable clinic reference and a clinic-unique, server-generated patient number. Do not accept patient number, clinic, creator, updater, or initial status from browser input.
- Patient page and API access must verify a server session plus an ACTIVE membership for the route's exact clinic; also require that clinic to be active. The initial patient permission allowlist is OWNER, MANAGER, DOCTOR, and RECEPTIONIST. STAFF is denied until a reviewed finer-grained policy exists.
- Every patient read, list, search, edit, and lifecycle update must scope the database filter by the authorized clinic. A cross-clinic patient ID should return a generic not-found response. A URL clinic ID is only a selector and never authorization.
- Generate patient numbers with an atomic per-clinic sequence; do not count patients or reuse numbers. Gaps are allowed. Enforce `{ clinic, patientNumber }` uniqueness.
- Normalize and bound patient input on the server. Never store patient credentials or add clinical history, diagnoses, prescriptions, or attachments in the patient profile module.
- Apply Patient and PatientSequence indexes through the guarded development index script. Never enable automatic production indexing or use destructive synchronization.
- Treat patient data as sensitive: minimize DTO fields, do not put patient values in logs, and use only `MONGODB_TEST_URI` for any integration tests.

## Doctor management

- Doctor is a clinic-owned professional record, not a User account. Require an immutable clinic reference and server-generated doctor number from the independent `doctorNumber` key in PatientSequence. Do not accept number, clinic, actor IDs, or initial status from client payloads.
- OWNER and MANAGER may manage doctor records. DOCTOR and RECEPTIONIST may read the directory and profiles but may not register, edit, link accounts, or change status. STAFF is denied. Every page and API must independently check the current active membership and active clinic.
- Clinic-scoped doctor queries always include the authorized clinic. Cross-clinic doctor IDs return not found. Do not make doctor email or license number globally unique.
- Optional account association may link only an existing active User who already has an ACTIVE DOCTOR membership in the same clinic. Never create users, alter platform roles, or create memberships from doctor management. Enforce one linked Doctor per User per clinic.
- Apply Doctor indexes through the guarded development index script; preserve `autoIndex: false` and never run destructive index synchronization.

## Patient-doctor assignments

- Store patient-doctor relationships in the separate `PatientDoctorAssignment` model. Do not embed assignment arrays in Patient or Doctor.
- Assignment creation requires an ACTIVE patient and ACTIVE doctor, both queried with the authorized clinic scope. Never accept clinic or actor identity from the request body.
- A partial unique `{ clinic, patient, doctor }` index for ACTIVE records prevents concurrent duplicate active pairs while preserving inactive history. Deactivate by recording status, actor, and timestamp; never delete history.
- OWNER and MANAGER may create/deactivate assignments. DOCTOR may read only assignments for their own linked Doctor record; RECEPTIONIST may read clinic assignment history; STAFF is denied. Reuse active clinic membership checks and independently authorize each page and API.
- Doctor-side history exposes only patient number and name, not contact details. Apply assignment indexes through the guarded index script; do not enable automatic index creation or destructive synchronization.

## Appointment scheduling

- Appointments are clinic-owned. Every operation verifies active clinic membership and scopes appointment, patient, doctor, assignment, and availability reads/writes to that clinic.
- Only OWNER/MANAGER and RECEPTIONIST may manage appointments. DOCTOR is read-only and limited to appointments for the linked Doctor record. Only OWNER/MANAGER can manage availability. STAFF is denied.
- New/rescheduled bookings require active patient and doctor records plus an ACTIVE same-clinic patient-doctor assignment. The appointment timezone comes from the Clinic document, never request input.
- Convert clinic wall-clock date/time to UTC on the server. Reject invalid, nonexistent, or ambiguous DST local times. Use five-minute aligned slot boundaries.
- Prevent overlapping patient/doctor bookings with active `AppointmentSlot` unique resource-slot keys and a MongoDB transaction that writes appointment and both resource reservations together. A pre-insert query is not a concurrency guard. Cancellation, completion, no-show, and reschedule release slot records transactionally; never delete appointment history.
- Appointments use the independent `appointmentNumber` key in `PatientSequence`. Apply Appointment, DoctorAvailability, and AppointmentSlot indexes only through the guarded index script. MongoDB transactions require a replica-set-capable deployment, and the reservation unique index must be deployed before enabling booking.
- Allow only the declared state transitions and prohibit edits to terminal appointments. Keep cancellation actor/time/reason where provided.

## Error handling

- Handle expected failures explicitly and return safe, actionable messages.
- Keep diagnostic details in server logs; do not expose them in user-facing errors.
- Avoid swallowing errors or using empty catch blocks.
- Use framework error boundaries for unexpected route rendering failures.
- Do not log credentials, tokens, or sensitive health information.

## Security and healthcare data

- Treat patient and clinic information as highly sensitive.
- Apply least privilege, secure cookie/session settings when authentication is added, input validation, output minimization, and safe file handling.
- Protect against injection, cross-site scripting, CSRF where relevant, insecure direct object references, and accidental secret exposure.
- Do not claim compliance with healthcare regulations without a verified implementation and appropriate review.
- Never add real patient data, credentials, or production secrets to source control.

## Testing and verification

- Add tests alongside the feature when requested or when the phase plan calls for them.
- For changes, run relevant TypeScript, ESLint, build, and behavior checks when practical; report exactly which checks ran and their results.
- Do not suppress failures to make checks pass. Fix introduced issues and distinguish pre-existing failures clearly.
- Avoid claiming verification that was not performed.

## Git and documentation

- Keep changes focused and preserve existing functionality.
- Never silently remove or replace existing functionality; explain and obtain direction when a requested change conflicts with existing behavior.
- Use clear, descriptive commit messages if commits are requested.
- Update README and relevant docs when commands, architecture, or supported workflows change.
- Keep `.env.example` documented and free of real secrets. Ignore local environment files.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
