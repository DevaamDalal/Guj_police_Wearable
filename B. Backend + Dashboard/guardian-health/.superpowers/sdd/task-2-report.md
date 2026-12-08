# Task 2 Report: Backend Application Metrics

## Status
DONE

## Summary of Changes
1. **Installed Dependency**: Added `@hono/prometheus` to `server/package.json` and updated `server/bun.lock` (note: Bun v1.2+ uses `bun.lock` instead of `bun.lockb`).
2. **Integrated Middleware**:
   - Imported `prometheus` from `@hono/prometheus` in `server/index.ts`.
   - Mounted `registerMetrics` middleware globally (`app.use("*", registerMetrics)`).
   - Exposed Prometheus metrics endpoint at `/metrics` (`app.get("/metrics", printMetrics)`).
3. **Committed Changes**: Committed `server/package.json`, `server/bun.lock`, and `server/index.ts` with commit message `"feat: add hono prometheus metrics"`.
