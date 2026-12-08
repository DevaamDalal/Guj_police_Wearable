# Design Spec: Loki and Grafana Security Hardening

This design document outlines the security hardening of the Loki and Grafana observability services to prevent public exposure.

## Objective
Ensure Loki and Grafana are secured by default, accessible only internally or via secure localhost loopback bindings (requiring an SSH tunnel for administrators to access Grafana).

## Proposed Changes

### 1. Port Hardening
* **Loki**: Remove the host port mappings (`3100:3100`) from both `docker-compose.yml` and `docker-compose.dev.yml`. Loki is accessed internally by Promtail (to push logs) and Grafana (to display logs) via the Docker `internal` network (`http://loki:3100`). It does not need host exposure.
* **Grafana**: Restrict the host port mapping (`3001:3000`) to localhost (`127.0.0.1:3001:3000`) in both `docker-compose.yml` and `docker-compose.dev.yml`. This prevents Grafana from binding to public interfaces.

### 2. Default Authentication for Grafana
* We will inject Grafana admin credentials via environment variables:
  * `GF_SECURITY_ADMIN_USER`
  * `GF_SECURITY_ADMIN_PASSWORD`
* These will be added to the compose files as environment variable overrides, utilizing placeholders or direct values sourced from `.env.docker`.

## Verification Plan
1. Start the containers.
2. Confirm Loki (`port 3100`) and Grafana (`port 3001`) are not listening on external interfaces.
3. Confirm Grafana is accessible only on `http://127.0.0.1:3001`.
4. Log in using the configured custom admin credentials to ensure default `admin/admin` is disabled.
