# Observability Dashboards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement comprehensive observability by adding exporters and provisioning Grafana dashboards.

**Architecture:** Extend Docker Compose with cAdvisor, node-exporter, and postgres-exporter. Add Hono Prometheus middleware to the backend. Configure Grafana to auto-load a unified dashboard.

**Tech Stack:** Docker, Prometheus, Grafana, Hono.

## Global Constraints
- Apply compose changes to both `docker-compose.yml` and `docker-compose.dev.yml`.

---

### Task 1: Add Node Exporter and cAdvisor

**Files:**
- Modify: `docker-compose.yml`
- Modify: `docker-compose.dev.yml`

- [ ] **Step 1: Add to production compose**
  Add `node-exporter` and `cadvisor` services to `docker-compose.yml`.
  
  ```yaml
    node-exporter:
      image: prom/node-exporter:latest
      networks:
        - internal
      restart: unless-stopped
  
    cadvisor:
      image: gcr.io/cadvisor/cadvisor:latest
      volumes:
        - /:/rootfs:ro
        - /var/run:/var/run:ro
        - /sys:/sys:ro
        - /var/lib/docker/:/var/lib/docker:ro
      networks:
        - internal
      restart: unless-stopped
  ```

- [ ] **Step 2: Add to development compose**
  Add the same blocks to `docker-compose.dev.yml`.

- [ ] **Step 3: Commit**
  ```bash
  git add docker-compose.yml docker-compose.dev.yml
  git commit -m "feat: add node-exporter and cadvisor"
  ```

---

### Task 2: Backend Application Metrics

**Files:**
- Modify: `server/package.json`
- Modify: `server/index.ts`

- [ ] **Step 1: Install @hono/prometheus**
  Run: `cd server && bun add @hono/prometheus`

- [ ] **Step 2: Update server/index.ts**
  Import and mount the prometheus middleware.
  ```typescript
  import { prometheus } from '@hono/prometheus';
  // ...
  const { printMetrics, registerMetrics } = prometheus();
  app.use('*', registerMetrics);
  app.get('/metrics', printMetrics);
  ```

- [ ] **Step 3: Commit**
  ```bash
  git add server/package.json server/bun.lockb server/index.ts
  git commit -m "feat: add hono prometheus metrics"
  ```

---

### Task 3: Configure Prometheus

**Files:**
- Modify: `observability/prometheus/prometheus.yml`

- [ ] **Step 1: Update scrape configs**
  Add jobs for node-exporter, cadvisor, and update the backend job.
  
  ```yaml
    - job_name: 'node'
      static_configs:
        - targets: ['node-exporter:9100']
    - job_name: 'cadvisor'
      static_configs:
        - targets: ['cadvisor:8080']
    - job_name: 'backend'
      metrics_path: '/metrics'
      static_configs:
        - targets: ['backend:3000']
  ```

- [ ] **Step 2: Commit**
  ```bash
  git add observability/prometheus/prometheus.yml
  git commit -m "feat: configure prometheus scraping"
  ```

---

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

- [ ] **Step 2: Create Dashboard JSON**
  Create `observability/grafana/provisioning/dashboards/main.json` with a basic dashboard containing CPU/Mem metrics and Loki logs panel (abbreviated).

- [ ] **Step 3: Mount Dashboards in Compose**
  Update `docker-compose.yml` and `.dev.yml` Grafana service volumes:
  ```yaml
      - ./observability/grafana/provisioning/dashboards:/etc/grafana/provisioning/dashboards:ro
  ```

- [ ] **Step 4: Commit**
  ```bash
  git add observability/grafana/ docker-compose.yml docker-compose.dev.yml
  git commit -m "feat: provision grafana dashboards"
  ```
