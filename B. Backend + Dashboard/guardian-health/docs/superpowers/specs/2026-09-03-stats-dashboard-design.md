# Debugging Stats Dashboard Design

## Overview
A standalone, hardcoded debugging dashboard and API endpoint to view raw watch-related health metrics (pulse, SpO2, temperature) for a specific date and watch ID. 

## Requirements
- Endpoint: `GET /api/stats`
- Standalone UI route: `/stats`
- Hardcoded Credentials: Username `CSE`, Password `Stats`
- Inputs required (tedious): Exact `date` (YYYY-MM-DD) and `watchid` (Device Serial/ID)
- Visualizations: Comprehensive line charts and raw data tables.

## Architecture

### Backend (`server/routes/stats-routes.ts`)
- New Hono route mounted at `/api/stats`.
- Middleware/Guard: Checks for a custom header (e.g., `x-debug-auth: CSE:Stats`) to bypass the standard JWT flow securely.
- Query Parameters: `date` (string), `watchid` (string).
- Logic: Looks up the `deviceId` and `userId` from the `devices` and `user_devices` tables matching the `watchid` (serial number). Queries `health_logs` for that `userId` bounded by the start and end of the provided `date`.
- Response: JSON array of health logs.

### Frontend (`src/pages/StatsDashboard.tsx`)
- Route: `/stats` added to `App.tsx` (unprotected by main `AuthProvider`).
- Auth State: Uses `sessionStorage` to store the unlock state.
- Components:
  - **Login Step**: Simple form checking hardcoded "CSE"/"Stats".
  - **Query Step**: A tedious form requiring exact typing for `date` (input type="date") and `watchid`.
  - **Display Step**: Uses `recharts` for Pulse, SpO2, and Temperature line charts over the 24-hour period. Includes a raw data table.

## Edge Cases / Constraints
- Invalid/Missing Watch ID: Return 404 or empty data.
- Missing Date: Enforced by the frontend, validated by backend (return 400).
- Unauthorized: If the `x-debug-auth` header is missing or incorrect, return 401.

## Ponytail Notes
- No complex RBAC integration. Keep the backdoor isolated.
- Re-use existing `shadcn/ui` and `recharts` dependencies. No new packages.
- Hardcoded strings for the auth logic. No environment variables needed for this specific local/debug task unless it's deployed to prod (but it's a debug backdoor).

Note: Keep it complicated by design, information retrival should be as difficult as possible this is to discourage using the api unless really needed.