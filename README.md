# MediFlow

MediFlow is a clinic management SaaS project planned around multi-tenant clinic workflows, careful data isolation, and a clear, accessible user experience.

## Project objectives

- Establish a maintainable foundation for clinic administration.
- Add patient, clinician, appointment, encounter, prescription, and billing workflows in later phases.
- Use server-side authorization and enforce clinic tenant boundaries for all clinic-owned data.
- Keep the application approachable, responsive, and accessible.

## Current implementation status

This repository contains the initial Phase 1 development foundation: a Next.js App Router application, landing page, informational login and admin dashboard placeholders, shared SWR configuration, and global UI setup. Authentication, persistence, and healthcare workflows are not implemented. This is not a production-ready healthcare application and must not be used to store or process real patient data.

## Technology stack

- Next.js App Router, React, and strict TypeScript
- Tailwind CSS and shadcn/ui foundation
- MongoDB and Mongoose planned for a future phase
- SWR, Lucide React, and Sonner
- npm and ESLint

## Requirements

- Node.js version supported by the installed Next.js release (Node.js 20.9 or newer for Next.js 16)
- npm

## Installation

```bash
npm install
```

Copy `.env.example` to `.env.local` when local configuration is needed. The listed database, authentication, cloud storage, and email variables are placeholders for future phases. Do not add real secrets to source control. No environment variables are required to run the Phase 1 pages.

## Development commands

```bash
npm run dev      # Start Next.js with Turbopack
npm run lint     # Run ESLint
npm run build    # Create a production build
npm run start    # Serve the production build
npx tsc --noEmit # Check TypeScript
```

Open [http://localhost:3000](http://localhost:3000) after starting the development server.

## Folder structure

```text
app/                 App Router routes and route boundaries
  admin/dashboard/   Administrative dashboard foundation
  api/               Future Next.js Route Handlers
  login/             Sign-in placeholder
components/          Shared and business-area UI components
  ui/                shadcn/ui components
hooks/               Reusable client hooks
lib/                 Shared utilities and future server modules
  DataFetch/         SWR fetcher and configuration
  auth/              Future authentication helpers
  constants/         Shared constants
  models/            Future Mongoose models
  utils/             General utilities
types/               Shared TypeScript types
docs/                Project documentation
public/              Static assets
```

## Development roadmap

1. **Phase 1 — Foundation:** project setup, route placeholders, styling, and shared client data-fetching configuration.
2. **Phase 2 — Data layer:** MongoDB connection patterns, Mongoose models, and tenant-aware data access.
3. **Future phases:** authentication and authorization, clinic provisioning, and clinic workflows such as patients, doctors, appointments, clinical records, prescriptions, billing, payments, and reporting.

The roadmap is directional; no later phase is implemented by this repository yet.
