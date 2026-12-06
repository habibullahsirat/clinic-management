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

Invitation email uses the official Resend Node SDK from a server-only helper. Configure these values in `.env.local` or the deployment secret store:

```env
RESEND_API_KEY=re_...
MAIL_FROM=MediFlow <invitations@your-verified-domain.example>
NEXT_PUBLIC_APP_URL=https://your-application.example
```

Create a Resend account/API key, verify the sending domain in Resend, and use a sender address on that verified domain. `MAIL_FROM` and `RESEND_API_KEY` are server-only. Never put them in a `NEXT_PUBLIC_*` variable.

Clinic/invitation database work commits before the external email call. Delivery state is then marked `SENT` or `FAILED`. If configuration is missing or Resend rejects the message, the clinic and pending invitation remain safely stored, the UI reports that delivery failed, and no token is shown to an administrator. Configure Resend and issue a fresh invitation from the clinic detail page; that transaction revokes the old token and creates a new one. A successful Resend API response confirms provider acceptance, not inbox delivery. Integration tests intentionally blank Resend configuration and make no external email request. Real delivery was not automatically exercised.

Resend idempotency keys use the invitation record ID to reduce duplicate delivery during provider retries. If the application stops after sending but before saving `SENT`, the UI may show `PENDING`; re-invitation still issues a new token and invalidates the old token.

## Index management

`Clinic` declares text search on `name`/`slug`, status/creation-time lookup, and stable all-clinic pagination indexes. `ClinicInvitation` declares a unique token hash, one pending invite per clinic partial unique index, and clinic/email/status/expiration lookup indexes. The shared connection keeps `autoIndex: false`.

After deploying the schema, use `npm run db:indexes` only against the configured dedicated development database. It runs `createIndexes()` and never drops indexes. Production rollout requires a reviewed procedure that checks existing data and index definitions first. Do not run destructive index commands or `syncIndexes()`.

## Verification and operational limits

- `npm run db:verify:auth-test` verifies the separately configured `mediflow_test` target before integration testing.
- `node --conditions=react-server --import tsx --test tests/clinics.integration.test.ts` exercises clinic, invitation, and authorization APIs against only `mediflow_test`; it creates uniquely identified synthetic users/clinics and removes only their IDs.
- Unit tests validate schema/index declarations and request normalization without a live database.
- A replica-set-capable MongoDB deployment is required because clinic provisioning and invitation acceptance use transactions.
- Resend delivery requires an API key and verified sender domain. Without them, provisioning succeeds with a visibly failed email state and a safe re-invitation path.
- Clinic details and membership authorization do not implement a clinic workspace. Patient, clinician, and clinical workflows remain out of scope.
- This foundation has not undergone a production security, privacy, or regulatory compliance review.
