### Task 4: Provision Grafana Dashboard

**Files:**
- Create: `observability/grafana/provisioning/dashboards/dashboard.yml`
- Create: `observability/grafana/provisioning/dashboards/main.json`
- Modify: `docker-compose.yml`
- Modify: `docker-compose.dev.yml`

- [ ] **Step 1: Create Dashboard Provider**
  In `observability/grafana/provisioning/dashboards/dashboard.yml`:
  ```yaml
  apiVersion: 1
  providers:
    - name: 'Default'
      orgId: 1
      folder: ''
      type: file
      disableDeletion: false
      updateIntervalSeconds: 10
      options:
        path: /etc/grafana/provisioning/dashboards
  ```

- [ ] **Step 2: Generate the Dashboard JSON**
  Create a basic but professional Grafana dashboard JSON file at `observability/grafana/provisioning/dashboards/main.json`. It MUST be valid JSON.
  You can use a simple node script to build the JSON with panels for:
  - Node Exporter CPU (Prometheus: `100 - (avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)`)
  - Memory Usage (Prometheus: `100 * (1 - ((avg_over_time(node_memory_MemFree_bytes[5m]) + avg_over_time(node_memory_Cached_bytes[5m]) + avg_over_time(node_memory_Buffers_bytes[5m])) / avg_over_time(node_memory_MemTotal_bytes[5m])))`)
  - Application RPS (Prometheus: `sum(rate(http_request_duration_seconds_count[5m]))`)
  - Loki Logs panel (Loki: `{container=~".+"}`)

- [ ] **Step 3: Mount Dashboards in Compose**
  Update `docker-compose.yml` and `docker-compose.dev.yml` Grafana service volumes to include:
  ```yaml
      - ./observability/grafana/provisioning/dashboards:/etc/grafana/provisioning/dashboards:ro
  ```

- [ ] **Step 4: Commit**
  ```bash
  git add observability/grafana/ docker-compose.yml docker-compose.dev.yml
  git commit -m "feat: provision grafana dashboards"
  ```