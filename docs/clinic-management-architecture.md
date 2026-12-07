# Clinic management and owner invitations

Phase 5 adds platform-administrator clinic provisioning on top of the existing shared-database, global-user model. Clinics remain shared records in MongoDB; users are not embedded in clinic documents. Each clinic's owner access is represented by a separate `Membership` with role `OWNER` and status `ACTIVE`.

## Platform administration routes

- `GET /admin/clinics`: server-rendered list with MongoDB-backed name/slug text search, status filtering, and skip/limit pagination.
- `GET /admin/clinics/new`: clinic provisioning form with the initial owner's email.
- `GET /admin/clinics/[clinicId]`: clinic details, owner membership or invitation state, and activation control.
- `POST /api/admin/clinics`: protected provisioning API.
- `PATCH /api/admin/clinics/[clinicId]`: protected status API.
- `POST /api/admin/clinics/[clinicId]/invitations`: creates or replaces the pending initial-owner invitation.
- `DELETE /api/admin/clinics/[clinicId]/invitations/[invitationId]`: revokes a pending invitation.
- `GET /accept-invitation?token=...` and `POST /api/invitations/accept`: public bearer-link review and acceptance.

Every platform clinic page/API independently checks the existing platform-admin authorization helper. State-changing handlers check Origin. Clinic and membership IDs from the browser select records only after server authentication; they never confer a role. The invitation's clinic and OWNER role come from the stored invitation record.

## Provisioning and lifecycle

Clinic provisioning validates all Clinic schema fields, trims and normalizes contact email, lowercases and validates the slug, verifies the IANA timezone, and uppercases the three-letter currency. The server checks for a duplicate slug and MongoDB's unique slug index resolves concurrent duplicates. The new Clinic and initial OWNER invitation are committed in one MongoDB transaction.

Activation uses `Clinic.isActive`. Deactivation does not delete clinic, user, or membership records. In the same transaction, it revokes pending owner invitations. An inactive clinic cannot receive an owner invitation or accept an existing invitation; reactivation does not restore revoked invitations, so an administrator must issue a fresh invitation. Invitation creation and acceptance write the clinic inside their transaction to serialize against concurrent deactivation.

## Invitation lifecycle and account handling

Invitation tokens are 256-bit random URL-safe values. MongoDB stores only their SHA-256 hash. A unique hash index supports lookup; every acceptance checks invitation status and `expiresAt` in the query and rechecks that the clinic is active. The seven-day expiration is enforced by application code; invitation records are retained for lifecycle history rather than removed by a TTL index.

Only one pending initial-owner invitation is allowed per clinic. A partial unique index enforces this under concurrent requests. Re-inviting replaces the prior pending invitation in one transaction. Revocation and acceptance are terminal states; invalid, expired, revoked, and accepted tokens cannot be reused.

If the invited email has no account, acceptance collects the invitee's name and password, hashes it with the existing bcrypt helper, explicitly assigns platform role `USER`, creates one ACTIVE OWNER membership, and marks the invitation accepted in a single MongoDB transaction. If the email already has an account, the invitee must have a valid existing session whose normalized email matches. A different signed-in account is rejected. A user who already has a membership for this clinic is not silently promoted or rewritten.

The raw token is not stored, returned by administrative APIs, displayed in the admin UI, or logged. A fresh token is generated on every re-invitation. The acceptance link is sent only in the email message.

## Email delivery

Invitation email uses the official EmailJS Node.js SDK from a server-only helper. Set these server-only values in `.env.local` or the deployment secret store:

```env
EMAILJS_SERVICE_ID=
EMAILJS_TEMPLATE_ID=
EMAILJS_PUBLIC_KEY=
EMAILJS_PRIVATE_KEY=
NEXT_PUBLIC_APP_URL=https://your-application.example
```

### EmailJS setup

1. Create an EmailJS account.
2. Connect an email service.
3. Create an invitation template and use the exact variables `{{to_email}}`, `{{owner_name}}`, `{{clinic_name}}`, `{{invitation_url}}`, `{{expires_at}}`, and `{{platform_name}}`. Configure the template's recipient using `to_email`.
4. Copy the Service ID, Template ID, Public Key, and Private Key from EmailJS.
5. Enable API requests from non-browser applications in EmailJS Account > Security if required by the Node SDK.
6. Set `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, and `EMAILJS_PRIVATE_KEY` in `.env.local` or the deployment secret store. Never prefix these values with `NEXT_PUBLIC_`.
7. Restart the development server.
8. Send a test clinic-owner invitation from the platform-admin clinic page.

Set `NEXT_PUBLIC_APP_URL` to the application's public origin. A production invitation URL must use a publicly accessible HTTPS URL, never localhost.

Clinic/invitation database work commits before the external email call. Delivery state is then marked `SENT` or `FAILED`. If EmailJS configuration is missing or EmailJS rejects the request, the clinic and pending invitation remain safely stored, the UI reports delivery failure, and no token is shown to an administrator. Server diagnostics contain only a fixed failure category and, for provider rejections, the numeric HTTP status; provider response text, recipient addresses, credentials, and invitation URLs are never logged. Resolve the issue and issue a fresh invitation from the clinic detail page; that transaction revokes the old token and creates a new one. A successful EmailJS response confirms provider acceptance, not inbox delivery. Integration tests clear EmailJS configuration or mock the SDK and never send real emails. Real delivery was not automatically exercised.

For troubleshooting, `emailjs_configuration_missing` means one or more server environment values were absent when the application process handled the request. Restart the development server after editing `.env.local`. `emailjs_provider_access_rejected` (401/403) means check the keys and enable non-browser API requests in EmailJS Account > Security. `emailjs_provider_request_rejected` (typically 4xx) means check the Service ID, Template ID, and template recipient/parameter mappings. `emailjs_provider_rate_limited` means wait before trying again; `emailjs_provider_unavailable` indicates a provider-side 5xx response. These diagnostics intentionally omit raw provider messages.

The application makes one provider request and does not retry automatically. EmailJS does not expose the idempotency-key behavior previously used by the former provider; if EmailJS accepts a message but the connection fails before MediFlow records `SENT`, delivery may be marked `FAILED` and a manual re-invitation creates a fresh token.

## Index management

`Clinic` declares text search on `name`/`slug`, status/creation-time lookup, and stable all-clinic pagination indexes. `ClinicInvitation` declares a unique token hash, one pending invite per clinic partial unique index, and clinic/email/status/expiration lookup indexes. The shared connection keeps `autoIndex: false`.

After deploying the schema, use `npm run db:indexes` only against the configured dedicated development database. It runs `createIndexes()` and never drops indexes. Production rollout requires a reviewed procedure that checks existing data and index definitions first. Do not run destructive index commands or `syncIndexes()`.

## Verification and operational limits

- `npm run db:verify:auth-test` verifies the separately configured `mediflow_test` target before integration testing.
- `node --conditions=react-server --import tsx --test tests/clinics.integration.test.ts` exercises clinic, invitation, and authorization APIs against only `mediflow_test`; it creates uniquely identified synthetic users/clinics and removes only their IDs.
- Unit tests validate schema/index declarations and request normalization without a live database.
- A replica-set-capable MongoDB deployment is required because clinic provisioning and invitation acceptance use transactions.
- EmailJS delivery requires all four server-side values above. Without them, provisioning succeeds with a visibly failed email state and a safe re-invitation path.
- Clinic details and membership authorization do not implement a clinic workspace. Patient, clinician, and clinical workflows remain out of scope.
- This foundation has not undergone a production security, privacy, or regulatory compliance review.
