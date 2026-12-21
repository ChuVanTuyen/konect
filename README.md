# Konect

A TypeScript npm workspace with a Next.js blog, React chat, Angular admin, and Express API.

## Requirements

Node.js 20.19+, 22.12+, or 24 and npm. Install dependencies with `npm install`.

## Development

Run `npm run dev` from the root to start all four services:

| Service | URL |
| --- | --- |
| Blog | http://localhost:3000 |
| Chat | http://localhost:5173 |
| Admin | http://localhost:4200 |
| API | http://localhost:4000/api/health |

Run an individual service with `npm run dev -w @konect/api` (or `@konect/blog`, `@konect/chat`, `@konect/admin`). Frontends can start independently; their API-backed features need the API running. Run `npm run build` and `npm run typecheck` from the root to check all workspaces.

Each service with configuration has an `.env.example`. Copy it to `.env` in the same directory to override defaults. The blog reads `API_URL` on the server; chat exposes `VITE_API_URL` to the browser. The admin uses `/api` and its development server proxies requests to the API; change `apps/admin/proxy.conf.json` to use another backend. In production, configure the web server to route `/api` to the API. Update the API's `CORS_ORIGINS` for browser clients served from other origins.

`packages/shared` contains API types and a small client used by the frontends. The API provides starter health, posts, and messages endpoints. Data is held in memory and resets when the API restarts. Chat is a basic HTTP example, not a real-time or persistent messaging system. Authentication, authorization, storage, and production deployment are not included; add these before exposing the applications publicly.
