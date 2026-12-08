# Task 1 Report: Add Node Exporter and cAdvisor

## Status
DONE

## Summary of Changes
1. **Production Docker Compose (`docker-compose.yml`)**:
   - Added `node-exporter` service (`prom/node-exporter:latest`) attached to the `internal` network.
   - Added `cadvisor` service (`gcr.io/cadvisor/cadvisor:latest`) with read-only volume mounts (`/`, `/var/run`, `/sys`, `/var/lib/docker`) attached to the `internal` network.
   - Positioned both services under the `# Observability Stack` section.

2. **Development Docker Compose (`docker-compose.dev.yml`)**:
   - Added identical `node-exporter` and `cadvisor` service definitions under the observability section.

## Verification
- Validated YAML syntax and configuration for both files via `docker compose -f docker-compose.yml config --quiet` and `docker compose -f docker-compose.dev.yml config --quiet` (both returned 0 errors).
- Verified clean git diff containing only the addition of the new services without modifying existing port exposures or security configurations.

## Commit Details
- Commit Hash: `fe16ecd`
- Commit Message: `feat: add node-exporter and cadvisor`
- Files changed: `docker-compose.yml`, `docker-compose.dev.yml`
