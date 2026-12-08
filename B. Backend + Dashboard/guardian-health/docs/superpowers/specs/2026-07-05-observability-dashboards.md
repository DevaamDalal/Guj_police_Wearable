# Design Spec: Production Observability Stack & Dashboards

## Objective
Enhance the observability stack to provide a comprehensive, executive-friendly Grafana dashboard covering Infrastructure, Application, Database, and Logs, complete with alerting and dynamic filtering.

## Architecture

### 1. Data Collection
To populate the dashboards, we must add metrics exporters to the Docker Compose stack:
* **cAdvisor**: Exposes Docker container resource metrics (CPU, Mem, Network).
* **Node Exporter**: Exposes host machine metrics.
* **PostgreSQL Exporter**: Exposes database health and query metrics.
* **Hono Prometheus Middleware**: The backend application will expose real HTTP request metrics (RPS, Latency, Errors) via the `@hono/prometheus` package at a `/metrics` endpoint.
* **Prometheus**: Updated `prometheus.yml` to scrape these new endpoints.

### 2. Dashboards (Grafana Provisioning)
A JSON dashboard will be provisioned automatically via Grafana's file provisioning.
* **Variables**: `service`, `container`, `job`.
* **Layout**:
  * **Infrastructure Row**: CPU, Memory, Disk usage gauges and timeseries.
  * **Application Row**: API Latency (P50/P95/P99), Request Rates (RPS), Error Rates (HTTP 4xx/5xx).
  * **Database Row**: Active connections, cache hit ratio.
  * **Logs & Correlation**: Log panels querying Loki. Exemplars and data links will allow navigating from metric spikes to logs.

### 3. Alerting Rules
Provisioned Grafana alerts:
* High CPU (>80% for 5m)
* High Memory (>85% for 5m)
* Elevated Application Error Rates

## Implementation Steps
1. Add exporters to `docker-compose.yml` and `docker-compose.dev.yml`.
2. Install `@hono/prometheus` and integrate it into `server/index.ts`.
3. Update `prometheus.yml` scrape configs.
4. Add Grafana dashboard provisioning config and the compiled dashboard JSON.
