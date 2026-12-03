# Database architecture

MediFlow uses one shared MongoDB database through Mongoose. The Phase 2 foundation provides connection handling and the global identity, clinic, and membership collections. It does not implement authentication or clinic workflows.

## Connection lifecycle

`lib/mongodb.ts` reads `MONGODB_URI` through the server-only helper in `lib/env.ts`. The helper validates the URI scheme and required hostname only when a database operation asks for a connection, so public routes do not depend on database configuration. A pending connection promise and a connected instance are cached on `globalThis` to survive development hot reload and to coalesce concurrent connection requests.

The MongoDB connection uses a maximum pool size of 10 and the driver's 30-second connect/server-selection timeouts. Connection errors are mapped to sanitized `DatabaseError` messages; raw driver errors and connection strings are not returned to callers or printed by the verification scripts. Automatic index creation is disabled for the shared connection.

## User, Clinic, Membership, and Session relationships

- **User** is a global identity. Email is trimmed and lowercased, indexed uniquely, and `passwordHash` is excluded from query selection, `toJSON()`, and `toObject()` output. `platformRole` distinguishes platform administrators from ordinary users; clinic ownership does not grant platform privileges.
- **Clinic** represents a tenant. It stores contact details, a structured address, timezone, currency, active state, and a small typed settings object for future clinic-specific preferences. Its normalized slug has a unique index.
- **Membership** is a separate join collection with required ObjectId references to User and Clinic. It stores the user's role and status within that clinic. This supports users belonging to multiple clinics with different roles per clinic.

Membership does not embed or duplicate user/clinic documents. Future authorization must derive clinic access from a verified server-side identity and a Membership record. Client-supplied clinic IDs are selectors only; they never grant access.

**Session** stores a user's reference, the SHA-256 hash of a random session token, fixed expiration, and last activity. Raw tokens are only issued in HttpOnly cookies and are never persisted. **LoginAttempt** stores HMAC-keyed throttle buckets rather than email/IP values. See [authentication-architecture.md](authentication-architecture.md) for session, role, cookie, and throttling details.

## Tenant isolation principles

User documents are global and are not clinic-owned. Every future clinic-owned document must include a required clinic reference. Every read, write, update, delete, search, export, and nested-record query must include the clinic scope authorized for the signed-in user. ObjectId unpredictability is not an authorization check. The current models do not contain business data or operations.

## Indexing strategy

The schemas declare these indexes:

| Collection | Index | Purpose |
| --- | --- | --- |
| users | `{ email: 1 }`, unique | One global identity per normalized email |
| clinics | `{ slug: 1 }`, unique | Stable, globally unique clinic address |
| memberships | `{ user: 1, clinic: 1 }`, unique | One membership per user and clinic pair |
| memberships | `{ clinic: 1, status: 1 }` | Find memberships for a clinic by status |
| memberships | `{ user: 1, status: 1 }` | Find a user's memberships by status |
| sessions | `{ tokenHash: 1 }`, unique | Resolve an opaque session token without storing it |
| sessions | `{ user: 1 }` | Find/revoke a user's sessions |
| sessions | `{ expiresAt: 1 }`, TTL | Asynchronous cleanup of expired session documents |
| loginAttempts | `{ bucketHash: 1 }`, unique | Atomic keyed throttle bucket updates |
| loginAttempts | `{ expiresAt: 1 }`, TTL | Cleanup of expired throttle state |

Automatic index creation is disabled by `lib/mongodb.ts`. For a database whose name ends with `dev`, `development`, `test`, or `testing`, `npm run db:indexes` explicitly calls Mongoose `createIndexes()` for foundational and authentication models. The command refuses production mode and other database names. It creates declared indexes and never drops existing ones.

Production uses `autoIndex: false`; index changes must be reviewed and applied through a controlled deployment procedure after checking for conflicting data and existing index definitions. Do not use `syncIndexes()` or automatic index drops in production.

## Future collection conventions

- Put Mongoose schemas and models in `lib/models/`, with one readable model per file and exports collected in `lib/models/index.ts` where useful.
- Check `mongoose.models` before compiling a model to make hot reload safe.
- Give every clinic-owned document a required `clinic` ObjectId reference and add compound indexes that begin with the clinic scope for common access patterns.
- Keep documents bounded. Use references for independent entities and avoid embedding high-growth histories or cross-tenant records.
- Add server-side data-access functions only when a concrete workflow needs them. Keep authorization and clinic scoping together at the server boundary.

## Local development and verification

Store the Atlas URI in the ignored `.env.local` file as `MONGODB_URI=...`. Use a database such as `mediflow_dev`; never place credentials in source control. `npm run db:verify` checks the connection with a read-only ping and reports the database name, connection state, and in-memory model/collection registrations. It refuses production mode and database names without an explicit development/test suffix. It does not expose a public API endpoint.

`npm test` runs unit tests without a database connection. Integration tests, if added later, must use a dedicated test database and must never target production.

## References

- [Mongoose connections](https://mongoosejs.com/docs/connections.html)
- [Mongoose TypeScript schemas](https://mongoosejs.com/docs/typescript/schemas.html)
- [Mongoose indexes in production](https://mongoosejs.com/docs/production/indexes.html)
- [MongoDB Atlas application connections](https://www.mongodb.com/docs/atlas/driver-connection/)
- [MongoDB Atlas IP access lists](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
- [Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables)
- [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers)
