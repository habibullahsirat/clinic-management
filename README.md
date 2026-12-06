# MediFlow

MediFlow is a clinic management SaaS project planned around multi-tenant clinic workflows, careful data isolation, and a clear, accessible user experience.

## Project objectives

- Establish a maintainable foundation for clinic administration.
- Add patient, clinician, appointment, encounter, prescription, and billing workflows in later phases.
- Use server-side authorization and enforce clinic tenant boundaries for all clinic-owned data.
- Keep the application approachable, responsive, and accessible.

## Current implementation status

This repository contains Phases 1-10: project foundation, MongoDB/Mongoose infrastructure, first-party authentication, platform dashboard, clinic provisioning, patient and doctor management, patient-doctor assignments, appointment scheduling, and clinical encounters. All access to clinic-owned data is server-authorized and tenant-scoped. Prescriptions and billing remain unimplemented. This is not a production-ready healthcare application and must not be used to store or process real patient data.

## Technology stack

- Next.js App Router, React, and strict TypeScript
- Tailwind CSS and shadcn/ui foundation
- MongoDB Atlas and Mongoose for server-side persistence
- SWR, Lucide React, and Sonner
- npm and ESLint

## Requirements

- Node.js 20.19 or newer (required by the installed Mongoose release and supported by Next.js 16)
- npm

## Installation

```bash
npm install
```

Copy `.env.example` to `.env.local` for local configuration. Set `MONGODB_URI` when using database functionality and configure a private `AUTH_SECRET` of at least 32 bytes. Generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Set `NEXT_PUBLIC_APP_URL` to the exact app origin; state-changing requests check `Origin` against it. To send clinic owner invitations, also configure `RESEND_API_KEY` and `MAIL_FROM` with a verified Resend sender. Public pages do not require database or auth configuration. Keep secrets private and never commit `.env.local`.

### MongoDB Atlas setup

1. Create or select a project in MongoDB Atlas and create a cluster.
2. In **Database Access**, create a database user with a strong password and only the permissions needed for the development database.
3. In **Network Access**, allowlist your current development IP address. Avoid broad `0.0.0.0/0` access.
4. In the cluster's **Connect > Drivers** panel, copy the Node.js connection string. Replace the username, password, and database name with your own values. Percent-encode reserved characters in the password when required by the URI format.
5. Put the URI in `.env.local` as `MONGODB_URI=...`. Use a dedicated database name ending in `dev`, `development`, `test`, or `testing` for local verification and index creation.
6. Run `npm run db:verify` to check the connection. The script only accepts development/test database names, pings the server, and reports model/collection registration. It never prints the URI.

MongoDB's official guides cover [connecting from an application](https://www.mongodb.com/docs/atlas/driver-connection/), [database users and driver connection strings](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/), and [IP access lists](https://www.mongodb.com/docs/atlas/security/ip-access-list/).

See [docs/database-architecture.md](docs/database-architecture.md) for connection, tenant isolation, and index management decisions.
See [docs/clinical-encounters-architecture.md](docs/clinical-encounters-architecture.md) for encounter access, numbering, finalization, and sensitive-data boundaries.

## Development commands

```bash
npm run dev      # Start Next.js with Turbopack
npm run lint     # Run ESLint
npm test         # Run database unit tests; no database connection is required
npm run db:verify:auth-test # Verify the isolated mediflow_test target (read-only)
npm run test:auth:integration # Run auth flows against mediflow_test only
node --conditions=react-server --import tsx --test tests/clinics.integration.test.ts # Clinic, invitation, and patient isolation flows against mediflow_test only
node --conditions=react-server --import tsx --test --test-name-pattern="clinical encounters" tests/clinics.integration.test.ts # Focused clinical encounter integration checks against mediflow_test only
node --conditions=react-server --import tsx --test --test-name-pattern="appointment bookings" tests/clinics.integration.test.ts # Focused appointment transaction checks against mediflow_test
npm run db:verify # Verify a configured development/test Atlas connection
npm run db:indexes # Create declared indexes in a development/test database; run before clinic provisioning and patient registration
npm run auth:bootstrap # One-time interactive platform admin creation
npm run build    # Create a production build
npm run start    # Serve the production build
npx tsc --noEmit # Check TypeScript
```

Open [http://localhost:3000](http://localhost:3000) after starting the development server.

## Folder structure

```text
app/                 App Router routes and route boundaries
  admin/dashboard/   Administrative dashboard foundation
  admin/clinics/     Platform clinic listing, provisioning, details, and lifecycle
  clinic/[clinicId]/ Clinic-scoped patient directory and records
                     Doctor directory, assignments, appointments, and availability
  accept-invitation/ Owner invitation review and acceptance
  api/admin/         Protected dashboard and clinic management Route Handlers
  api/auth/          Login, logout, and current-user Route Handlers
  login/             Sign-in placeholder
components/          Shared and business-area UI components
  admin/             Authenticated shell, dashboard overview, and logout
  clinic/            Clinic provisioning and owner invitation UI
  ui/                shadcn/ui components
hooks/               Reusable client hooks
lib/                 Shared utilities and future server modules
  DataFetch/         SWR fetcher and configuration
  auth/              Password, session, cookie, throttling, and authorization helpers
  constants/         Shared constants
  models/            Mongoose User, Clinic, Membership, Patient, Doctor, Assignment, Invitation, Session, and LoginAttempt models
  utils/             General utilities
scripts/             Local database verification and dev index tooling
tests/               Database unit tests
types/               Shared TypeScript types
docs/                Project documentation
public/              Static assets
```

## Development roadmap

1. **Phase 1 - Foundation:** project setup, route placeholders, styling, and shared client data-fetching configuration. Complete.
2. **Phase 2 - Data layer:** MongoDB connection infrastructure, foundational Mongoose models, and tenant isolation conventions. Complete.
3. **Phase 3 - Authentication:** first-party login, MongoDB sessions, authorization foundation, and initial admin bootstrap. Complete; operational review and security hardening remain necessary before production.
4. **Phase 4 - Platform admin dashboard:** responsive authenticated shell and live aggregate overview for users, clinics, memberships, and platform administrators. Implemented; awaiting review.
5. **Phase 5 - Clinic management:** platform-admin clinic provisioning, status management, and secure initial-owner invitations. Implemented; awaiting review. Resend configuration is required for real email delivery.
6. **Phase 6 - Patient management:** clinic-scoped patient registration, directory, profiles, editing, and status management. Implemented; awaiting review.
7. **Phase 7 - Doctor management:** clinic-scoped doctor profiles, directory, registration, and lifecycle management. Complete.
8. **Phase 8 - Patient-doctor assignments:** clinic-scoped assignment creation, deactivation, and preserved history. Complete.
9. **Phase 9 - Appointment scheduling:** clinic-local scheduling, availability, and concurrency-safe reservations. Implemented; awaiting review.

See [docs/authentication-architecture.md](docs/authentication-architecture.md) for configuration, bootstrap, session behavior, and security limitations. Before bootstrap, point `MONGODB_URI` at the intended development database, configure `AUTH_SECRET`, and run `npm run db:indexes`. The interactive bootstrap requires a terminal and cannot create a second initial platform administrator. Auth integration tests require a separate `MONGODB_TEST_URI` targeting exactly `mediflow_test`; they do not fall back to `MONGODB_URI` and generate an ephemeral test-only `AUTH_SECRET`.

See [docs/admin-dashboard-architecture.md](docs/admin-dashboard-architecture.md) for dashboard authorization, metrics, revalidation, and UI structure.

See [docs/clinic-management-architecture.md](docs/clinic-management-architecture.md) for clinic routes, lifecycle, invitation acceptance, Resend setup, and index deployment. Run `npm run db:indexes` against the dedicated development database before provisioning clinics. Clinic creation and acceptance use MongoDB transactions and require a replica-set-capable deployment.

Patient and doctor tenant-isolation integration scenarios run through `tests/clinics.integration.test.ts` against `mediflow_test`. See [docs/patient-management-architecture.md](docs/patient-management-architecture.md) for patient routes, tenant authorization, patient-number generation, status handling, and index deployment.

See [docs/doctor-management-architecture.md](docs/doctor-management-architecture.md) for doctor routes, role permissions, account association, clinic-local numbering, and index deployment.

See [docs/patient-doctor-assignment-architecture.md](docs/patient-doctor-assignment-architecture.md) for assignment ownership, permissions, history, and index deployment.

See [docs/appointment-scheduling-architecture.md](docs/appointment-scheduling-architecture.md) for appointment routes, timezone conversion, availability, state transitions, and conflict prevention.
