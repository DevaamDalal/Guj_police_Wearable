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