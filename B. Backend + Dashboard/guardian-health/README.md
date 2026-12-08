# Surat Police Health Monitoring System

A police health monitoring platform for Surat Rural that combines a React/Vite frontend, a Bun/Hono backend, Drizzle database access, and a Caddy reverse proxy so the app runs from `http://localhost` in development.

## What This Project Includes

### Frontend

The UI is a Vite + React + TypeScript app with pages for:

- Login
- Command dashboard
- District overview
- Subdistrict live dashboard
- Live map
- Personnel management
- Officer directory
- Devices
- Analytics
- Alerts
- Settings
- Not found fallback

The dashboard layer includes live KPI cards, district grids, alert feeds, activity charts, quick stats, and subdistrict monitoring views.

### Backend

The backend is a standalone Bun + Hono service in `server/` with feature routes for:

- Authentication (`/api/auth/login`, `/api/auth/me`, `/api/auth/logout`)
- Health monitoring (`/api/health`, `/api/health/ingest`)
- Dashboard metadata (`/api/meta/dashboard`, `/api/meta/districts`)
- Alerts (`/api/alerts`)
- Devices (`/api/devices`)
- Personnel (`/api/personnel`, `/api/personnel/officers`, `/api/personnel/export`)
- Transfers (`/api/transfers`, approvals, denials, exports)
- Users (`/api/users`, officer listing, sample officers, archive)

### Platform / Data

- PostgreSQL for persistence
- Drizzle ORM and migrations
- Health ingestion with JWT verification
- Session-based auth for protected routes
- Caddy reverse proxy for localhost-only access in Docker

## Run The Project

### Recommended: Docker on localhost

This is the simplest way to run the whole stack. The frontend and API are available through `http://localhost`, and the backend is not meant to be opened directly on `:3000` in this mode.

1. Make sure Docker is running.
2. Check the env files if you need to customize credentials:
   - `.env.docker`
   - `server/.env.docker`
3. Start the stack:

```bash
docker compose -f docker-compose.dev.yml up --build
```

4. Open the app:
   - `http://localhost`

5. Useful checks:
   - `http://localhost/api/health`
   - `http://localhost/api/auth/me`

### Frontend Only

Use this if you want the Vite dev server without Docker.

1. Install dependencies:

```bash
bun install
```

2. Copy or edit `.env` from `.env.example`.
3. Start the frontend:

```bash
bun run dev
```

4. Open the Vite URL shown in the terminal.

### Backend Only

Use this for backend debugging or API work.

1. Install backend dependencies:

```bash
cd server
bun install
```

2. Copy or edit `server/.env` from `server/.env.example`.
3. Start the backend:

```bash
bun run dev
```

4. The backend listens on `http://localhost:3000` when run directly.

## Environment Variables

### Root `.env`

Used by the frontend build/dev flow.

```bash
VITE_API_BASE_URL=
VITE_API_PROXY_TARGET=http://localhost:3000
```

### `server/.env`

Used by the backend when running locally outside Docker.

```bash
DATABASE_URL=postgresql://user:password@host:5432/dbname?sslmode=require
API_PORT=3000
CORS_ALLOWED_ORIGINS=http://localhost:8080
```

### Docker env files

The Docker compose setup reads from:

- `.env.docker`
- `server/.env.docker`

## Scripts

### Frontend root

```bash
bun run dev
bun run build
bun run lint
bun run test
bun run preview
```

### Backend `server/`

```bash
bun run dev
bun run start
bun run db:init
bun run db:seed
bun run db:generate
bun run db:push
bun run db:migrate
bun run db:studio
```

## Major Features

### User-Facing Features

- Role-based login and session handling
- Command center dashboard for overall visibility
- District-level drill-down views
- Subdistrict live monitoring dashboard
- Live map view for field awareness
- Personnel directory and management screens
- Device tracking and status views
- Alerts, analytics, and operational summaries
- Settings page and app-level navigation

### Monitoring Features

- Real-time health packet ingestion
- Latest health snapshot tracking
- Historical health logs
- Wearable device connectivity tracking
- Critical vitals detection
- Health alert creation for abnormal readings
- Online/offline device status updates

### Administrative Features

- Protected API routes with auth middleware
- Scoped dashboard metadata for districts and subdistricts
- Personnel creation, listing, export, and deletion
- Officer management and sample officer creation
- Transfer request workflow with approve/deny actions
- User archive workflow

### Security and Access Control

- Session-based authentication
- Protected routes require middleware validation
- CORS configuration for local development
- JWT verification for ingestion payloads
- Organization and view-scope aware access checks

### Infrastructure Features

- Caddy reverse proxy on `http://localhost`
- Backend remains internal to the Docker network
- PostgreSQL database container
- One-time database initialization container
- Health checks for backend and proxy startup

## API Quick Reference

- `GET /api/health` - service health
- `POST /api/health/ingest` - wearable ingestion
- `POST /api/auth/login` - sign in
- `GET /api/auth/me` - current session user
- `POST /api/auth/logout` - sign out
- `GET /api/meta/dashboard` - dashboard summary data
- `GET /api/meta/districts` - district and subdistrict metadata
- `GET /api/alerts` - alerts feed
- `GET /api/devices` - device list
- `GET /api/personnel` - personnel list
- `GET /api/personnel/officers` - officer list
- `GET /api/personnel/export` - personnel export
- `GET /api/transfers` - transfer requests
- `GET /api/users/officers` - officers

## Notes

- The Docker setup is the normal path for running the full application locally.
- Direct backend access on `localhost:3000` is mainly for debugging when you run the backend outside Docker.
- The frontend source is in `src/` and the backend source is in `server/`.
- The app currently focuses on health monitoring, alerts, personnel workflows, and district/subdistrict dashboards.

