# Konect

A TypeScript npm workspace with a Next.js blog, Angular chat, React admin, and Express API.

## Requirements

Node.js 24 or later and npm. Install dependencies with `npm install`.

## Development

Run `npm run dev` from the root to start all four services:

| Service | URL |
| --- | --- |
| Blog | http://localhost:3000 |
| Chat | http://localhost:5173 |
| Admin | http://localhost:4200 |
| API | http://localhost:4000/api/health |

Run an individual service with `npm run dev -w @konect/api` (or `@konect/blog`, `@konect/chat`, `@konect/admin`). Frontends can start independently; their API-backed features need the API running. Run `npm run build` and `npm run typecheck` from the root to check all workspaces.

Each service with configuration has an `.env.example`. Copy it to `.env` in the same directory to override defaults. The blog reads `API_URL` on the server. Chat and admin use `/api` and their development servers proxy requests to the API; change `apps/chat/proxy.conf.json` (Angular) or `apps/admin/vite.config.ts` (React/Vite) to use another backend. Chat no longer reads `VITE_API_URL`; migrate any existing override to its proxy configuration. In production, configure the web server to route `/api` to the API. Update the API's `CORS_ORIGINS` for browser clients served from other origins.

`packages/shared` contains API types and a small client used by the frontends.

## Backend

The Express API uses a persistent SQLite database (created automatically at `apps/api/data/konect.sqlite`), relational migrations, validated routes, session-based authentication, administrator authorization and structured request logging. The existing blog and chat screens work with the development API. Production requires authentication to send messages by default; the starter chat and admin screens do not yet have authentication UI.

- Run backend integration tests with `npm run test -w @konect/api`.
- Run the compiled API with `npm run build -w @konect/api` followed by `npm start -w @konect/api`.
- See [backend architecture and API documentation](docs/backend-architecture.md) for technical decisions, the data model, endpoints, configuration and administrator provisioning.
