# Authentication and authorization architecture

MediFlow uses first-party server-side authentication. Authentication is implemented for the initial platform administration foundation only; it does not provision clinics or implement healthcare workflows. Do not treat the current application as production-ready or use it to store patient information.

## Passwords and user identity

Email addresses are trimmed and lowercased by the User schema and have a unique index. Passwords are validated on the server and hashed with `bcryptjs`; the default cost is 12 and `BCRYPT_ROUNDS` may be set from 10 through 15 after performance review. Bcrypt inputs exceeding its byte limit are rejected rather than truncated. The database stores only `passwordHash`; it is excluded from normal selection and serialization. Login uses a dummy bcrypt comparison for unknown users and returns a generic invalid-credentials message.

## Sessions and cookies

The server generates 256-bit random session tokens and returns them only in the HttpOnly `mediflow_session` cookie. MongoDB stores only the token's SHA-256 hash. Sessions have a fixed seven-day absolute expiry, checked in every lookup; activity timestamps may be refreshed but expiry is never extended. Logout deletes the session. The cookie uses `SameSite=Lax`, `Path=/`, and `Secure` in production. Session records have a user index and an `expiresAt` TTL index; TTL cleanup is asynchronous and is not used as the authorization expiry check.

`AUTH_SECRET` must contain at least 32 bytes. It keys HMAC hashes for IP and login-throttle identifiers. Generate a random value with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`, store it only in `.env.local` or the deployment secret manager, and never expose it through a `NEXT_PUBLIC_` variable.

## Roles and authorization

`platformRole` is either `USER` or `PLATFORM_ADMIN`; a clinic OWNER is not a platform administrator. Platform administration requires an active authenticated user with `PLATFORM_ADMIN`. Clinic authorization helpers derive the user identity from the verified session and query the Membership collection for `status: ACTIVE`; invited and suspended memberships are rejected. Role-specific checks compare the role on that database record. Every future clinic-owned query must also include the authorized clinic scope.

Protected server pages perform server-side checks. Every protected Route Handler must independently call the relevant authorization helper and return JSON status responses. Client-side SWR state and navigation behavior are never authorization controls.

## CSRF, throttling, and response safety

Cookie-authenticated state-changing auth requests require an `Origin` matching the configured `NEXT_PUBLIC_APP_URL` origin. Auth responses disable caching. Login throttling is persisted in MongoDB: HMAC-hashed email and (when available from trusted proxy headers) IP buckets use atomic updates, a 15-minute failure window, and temporary lockout. No raw IP is persisted. Proxy header trust depends on correct deployment proxy configuration; the application does not independently authenticate arbitrary forwarding infrastructure. A future production deployment should add edge or gateway rate limiting and validate the trusted proxy chain. Database unavailability is returned as a sanitized service error.

## Initial administrator bootstrap

There is no public registration route. Configure the development database and `AUTH_SECRET`, then run `npm run auth:bootstrap` from an interactive terminal. It asks for an email, name, and hidden password input. A transaction creates one global `PLATFORM_ADMIN` user and a singleton bootstrap marker. Existing platform administrators, a marker, or a duplicate email prevent creation; existing users are never modified. The command disconnects after completion. Run only against the intended development environment and protect terminal access.

## Database and operational limitations

Session, login-attempt, and user indexes are declared in Mongoose schemas. `npm run db:indexes` creates declared indexes only when pointed at a database whose name ends in `dev`, `development`, `test`, or `testing`; it does not drop indexes. Production index changes require a reviewed deployment operation. The current login throttle is a simple database-backed baseline and can incur contention at high traffic; use a dedicated distributed rate-limiting service only after a separate architecture review. Integration flow verification requires an explicitly configured isolated test database; unit tests use no live database.
