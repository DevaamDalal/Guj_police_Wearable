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