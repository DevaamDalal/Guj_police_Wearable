# Task 4 Report: Provision Grafana Dashboard

## Status
DONE

## Summary of Changes
1. **Created Dashboard Provider**: Added `observability/grafana/provisioning/dashboards/dashboard.yml` configured to provision dashboards from `/etc/grafana/provisioning/dashboards`.
2. **Generated Dashboard JSON**: Created `observability/grafana/provisioning/dashboards/main.json` containing 4 observability panels:
   - Node Exporter CPU Usage (Prometheus)
   - Memory Usage (Prometheus)
   - Application RPS (Prometheus)
   - Loki Logs (Loki)
3. **Mounted Dashboards in Docker Compose**: Updated `docker-compose.yml` and `docker-compose.dev.yml` to mount `./observability/grafana/provisioning/dashboards:/etc/grafana/provisioning/dashboards:ro` into the Grafana service.
4. **Committed Changes**: Successfully committed all changes with commit message `feat: provision grafana dashboards`.

## Verification
- Validated JSON syntax and Grafana dashboard structure for `main.json`.
- Verified YAML syntax and volume mounts in both compose files.
- Confirmed git commit completion.
