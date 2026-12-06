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

Cookie-authenticated state-changing auth requests require an `Origin` matching the configured `NEXT_PUBLIC_APP_URL` origin. Auth responses disable caching. Login throttling is persisted in MongoDB: HMAC-hashed email and (when enabled) IP buckets use atomic updates, a 15-minute failure window, and temporary lockout. No raw IP is persisted. Forwarded IP headers are ignored unless `TRUSTED_PROXY_HEADERS=true`; set it only behind a proxy that strips client-supplied forwarding headers and writes trusted values. A future production deployment should still add edge or gateway rate limiting and validate the trusted proxy chain. Database unavailability is returned as a sanitized service error.

## Initial administrator bootstrap

There is no public registration route. Set `MONGODB_URI` to the intended development database (for example, `mediflow_dev`), configure `AUTH_SECRET`, and run `npm run auth:bootstrap` from an interactive terminal. The CLI refuses production mode and database names other than a `dev` or `development` suffix. It asks for an email, name, and hidden password input. Hidden input reads reuse stdin without destroying the stream between the password and confirmation prompts. Failures include a stage and sanitized diagnostic details for local troubleshooting. A transaction creates one global `PLATFORM_ADMIN` user and a singleton bootstrap marker. Existing platform administrators, a marker, or a duplicate email prevent creation; existing users are never modified. The command disconnects in its finalization path. Protect terminal access.

## Database and operational limitations

Session, login-attempt, and user indexes are declared in Mongoose schemas. `npm run db:indexes` creates declared indexes only when pointed at a database whose name ends in `dev`, `development`, `test`, or `testing`; it does not drop indexes. Production index changes require a reviewed deployment operation. The current login throttle is a simple database-backed baseline and can incur contention at high traffic; use a dedicated distributed rate-limiting service only after a separate architecture review.

Set `MONGODB_TEST_URI` explicitly in `.env.local` to a separate Atlas database named exactly `mediflow_test`. Run `npm run db:verify:auth-test` first; it performs only a ping and rejects other database names. `npm run test:auth:integration` separately requires both `MONGODB_TEST_URI=mediflow_test` and `MONGODB_URI=mediflow_dev`, generates a random 32-byte test-only `AUTH_SECRET`, verifies the connected database name, creates only declared indexes, and uses uniquely prefixed fixtures. It cleans up only fixture IDs, emails, memberships, sessions, rate-limit buckets, and the bootstrap marker it created. It refuses to run when a platform administrator or bootstrap marker already exists in the test database. Unit tests use no live database.
