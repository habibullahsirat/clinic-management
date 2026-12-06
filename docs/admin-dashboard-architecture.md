# Platform admin dashboard

## Route and authorization

`app/admin/layout.tsx` defers authenticated rendering to request time, requires a platform administrator, and provides the safe authenticated-user DTO to the shared admin shell. The dashboard page independently calls `requirePlatformAdmin()` before loading platform counts. Clinic roles do not grant platform access.

The dashboard's revalidation endpoint is `GET /api/admin/dashboard/summary`. It independently requires platform-admin authorization and returns only counts. It does not accept user, role, or clinic scope from the client. Authentication failures use the existing safe JSON responses; summary failures return a generic 503 response while logging only a sanitized database error code.

## Metrics

The summary is computed with parallel Mongoose `countDocuments()` queries:

- Registered users and users with `isActive: true` from `users`.
- Clinics and clinics with `isActive: true` from `clinics`.
- Memberships and memberships with `status: ACTIVE` from `memberships`.
- Active platform administrators with `platformRole: PLATFORM_ADMIN` and `isActive: true` from `users`.

No documents are loaded for display and no personal or credential fields are returned. Zero counts are displayed as zero. The server renders the first snapshot; SWR revalidates it on focus, reconnect, and explicit refresh. Unauthorized revalidation hides the previously loaded counts.

## Admin shell

The authenticated shell is a client component only for sidebar collapse, the mobile navigation dialog, and the profile menu. The server layout remains responsible for access control and passes only the safe user DTO. The mobile sidebar uses a native modal dialog for focus handling and Escape dismissal. Unimplemented destinations are disabled and labeled as coming soon.

Logout uses the existing Origin-protected logout endpoint. The UI displays success and navigates to sign-in only after the server confirms the response.

The dashboard displays platform account and clinic totals only. It does not show invented activity, trends, appointments, patients, revenue, or clinic performance. This foundation is not a production-ready healthcare application.
