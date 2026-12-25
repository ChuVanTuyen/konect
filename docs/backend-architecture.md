# Konect backend architecture

## Scope

Konect has three clients for a single community. The blog lists published stories, the chat displays a public community conversation, and the admin dashboard monitors and manages the community. The backend supports public reads, member identity and messaging, and administrator operations. Existing frontend starter screens continue to use the original API routes. The authentication and management endpoints are available for future UI integration.

## Architecture

```mermaid
flowchart TD
    Blog[Next.js blog] --> API
    Chat[Angular chat] --> API
    Admin[React admin] --> API
    API[Express HTTP application]
    API --> Auth[Authentication and sessions]
    API --> Posts[Posts]
    API --> Messages[Community messages]
    API --> Stats[Admin statistics]
    Auth --> DB[(SQLite)]
    Posts --> DB
    Messages --> DB
    Stats --> DB
```

The Express application is assembled in `apps/api/src/app.ts`. Its dependencies are injected through `createApp(config, database)`, letting integration tests exercise the same routes with isolated databases. Each feature module owns its validation, domain operations and SQL statements. Cross-cutting HTTP behavior lives in `http.ts`, database lifecycle and migration management in `database.ts`, and environment validation in `config.ts`. The entry point owns process lifecycle and graceful shutdown.

## Technical decisions

| Decision | Rationale and trade-offs |
| --- | --- |
| Modular monolith using Express 5 and TypeScript | Reuses the application's existing stack, keeps deployments and transactions simple, and separates feature responsibilities. Feature modules share a process and database. |
| SQLite with Node 24's built-in driver | Durable relational storage with no separate database service or native npm add-on. SQLite WAL and a bounded busy timeout support local concurrency. Synchronous queries and single-host storage limit throughput and horizontal scaling. |
| REST over JSON | Fits all three existing clients. Numeric IDs and array response shapes preserve the original contract. Lists have bounded cursor pagination. |
| Opaque bearer sessions | Random 256-bit credentials are stored as SHA-256 digests, with server-enforced expiry and revocation. Database lookups resolve the current role on every protected request. |
| Scrypt password hashes | Unique random salts and asynchronous scrypt (N=32768, r=8, p=3) provide adaptive password hashing using the Node standard library. Public registrations always create members. |
| Explicit administrator provisioning | A local CLI creates an administrator using supplied credentials. Existing accounts cannot gain privileges through registration or CLI contact with a duplicate email. |
| Zod input validation | Request schemas enforce required fields, lengths and cursor bounds. SQL statements bind parameters and database constraints enforce core invariants. |
| Public community chat | Messages are public; production posting requires a valid session by default. Authenticated authors are derived from their account. Development guest posting preserves the existing chat example. Delivery uses HTTP reads and cursor-based polling. |
| Application-level rate limits | Global request, authentication and message-write limits provide basic per-IP controls. Counters are process-local and reset on restart. |
| Versioned migrations | Startup checks SQLite's schema version and applies pending migrations in an immediate transaction. Initial welcome data is inserted once. |

References: [Node.js SQLite API](https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html), [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

## Data model

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : owns
    USERS o|--o{ MESSAGES : sends
    USERS {
        integer id PK
        text email UK
        text display_name
        text password_hash
        text role
        text created_at
    }
    SESSIONS {
        text token_hash PK
        integer user_id FK
        integer expires_at
    }
    POSTS {
        integer id PK
        text title
        text excerpt
        text body
        text created_at
        text updated_at
    }
    MESSAGES {
        integer id PK
        integer user_id FK
        text author
        text text
        text created_at
    }
```

Post and message IDs increase monotonically. The message author is a snapshot of the sender's display name. Seed or guest messages have a null user ID. Session expiry uses Unix milliseconds and database timestamps use UTC. Session expiry and user references are indexed and foreign keys are enforced.

## HTTP API

Base URL in development is `http://localhost:4000/api`. JSON request bodies use `Content-Type: application/json`. Authenticated clients send `Authorization: Bearer <token>`.

| Method | Route | Access | Response |
| --- | --- | --- | --- |
| GET | /health | Public | 200 service liveness |
| GET | /ready | Public | 200 or 503 database readiness |
| POST | /auth/register | Public | 201 session |
| POST | /auth/login | Public | 200 session |
| GET | /auth/me | Member/admin | 200 user |
| POST | /auth/logout | Member/admin | 204 revoked session |
| GET | /posts | Public | 200 post summaries |
| GET | /posts/:id | Public | 200 post detail |
| POST | /posts | Admin | 201 post detail |
| PUT | /posts/:id | Admin | 200 replaced post |
| DELETE | /posts/:id | Admin | 204 |
| GET | /messages | Public | 200 messages |
| POST | /messages | Member/admin, optional guest | 201 message |
| DELETE | /messages/:id | Admin | 204 |
| GET | /admin/stats | Admin | 200 counts of users, posts, messages |

### Payloads

- Registration accepts `{ email, displayName, password }`. Email is normalized to lowercase, display name is 1–80 characters, and password is 12–128 characters. Login accepts `{ email, password }`.
- Registration and login return `{ user: { id, email, displayName, role }, token, expiresAt }`. `expiresAt` is an ISO 8601 timestamp. The default session lifetime is 24 hours. Logout invalidates the current token.
- Post creation and replacement accept `{ title, excerpt, body? }` with limits of 200, 1,000 and 30,000 characters respectively. Post summaries return `{ id, title, excerpt }`; details additionally include `body`, `createdAt` and `updatedAt`.
- Message creation accepts `{ text }` for authenticated users and `{ author, text }` for guests when enabled. Authors have a maximum of 80 characters and text a maximum of 2,000. Responses contain `{ id, author, text }`.
- Admin statistics return `{ users, posts, messages }`, each an integer count.

### Pagination

Both collections support `?limit=50&after=123`. Limits range from 1 to 100 and default to 100. The exclusive cursor is the last returned ID. Posts are returned in ascending ID order. Messages without a cursor return the most recent page in ascending ID order; an explicit `after=0` starts from the beginning. For incremental message polling, request records after the latest seen ID, continuing while a full page is returned. Refresh the latest page periodically to reflect removals.

### Errors

Errors follow this shape:

```json
{
  "error": "Authentication required",
  "code": "UNAUTHORIZED",
  "requestId": "a-server-generated-uuid"
}
```

Validation errors also include a `details` array with field and message. The API uses 400 for invalid input, 401 for missing or invalid credentials, 403 for insufficient permissions, 404 for missing resources, 409 for duplicate registration, 413 for oversized bodies, 415 for unsupported encodings, 429 for rate limits and 500 for unexpected failures. Responses include `X-Request-Id` for correlation. Session responses use no-store caching directives.

## Operations

Run the API from its workspace with `npm run dev -w @konect/api`. On first start the database directory and schema are created automatically. Build with `npm run build -w @konect/api`, then run `npm start -w @konect/api`. Use `npm run test -w @konect/api` for HTTP and persistence integration tests.

| Variable | Default | Purpose |
| --- | --- | --- |
| NODE_ENV | development | Runtime environment |
| PORT | 4000 | HTTP port |
| DATABASE_PATH | data/konect.sqlite | Database path relative to API working directory |
| CORS_ORIGINS | Local frontend origins | Comma-separated exact browser origins |
| ALLOW_GUEST_MESSAGES | true outside production, false in production | Unauthenticated message creation |
| SESSION_TTL_HOURS | 24 | Session lifetime, 1–720 hours |
| TRUST_PROXY_HOPS | 0 | Number of trusted reverse proxy hops |

To provision an administrator, set `ADMIN_EMAIL`, `ADMIN_DISPLAY_NAME`, and `ADMIN_PASSWORD` in the command environment and run `npm run admin:create -w @konect/api`. The process uses the same database configuration as the server. Use a secure environment secret source and remove temporary credentials after creation.

Run the API as a single instance with persistent local storage, restricted filesystem access and HTTPS termination at a trusted reverse proxy. Set production origins explicitly and configure proxy hops for the actual deployment topology. Use a SQLite-aware online backup or stop the application before copying its database. Restore and validate backups before relying on them. On shutdown the process stops accepting new connections, drains requests, then closes the database. Requests are logged as structured JSON with correlation ID, method, route, status and duration; bodies, credentials and authorization headers are excluded.

## Evolution

The initial deployment targets one community and a modest workload. Multi-instance deployment would require a shared relational database such as PostgreSQL, distributed rate-limit storage, and coordinated migrations. Live message delivery could use Server-Sent Events or WebSockets with a durable cursor for reconnects and cross-instance messaging. Private conversations would require conversation membership and per-conversation authorization. Email verification, account recovery, identity-provider integration, frontend sign-in, audit history, and deployment-specific monitoring are outside the starter feature set.
