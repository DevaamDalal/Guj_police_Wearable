# Loki and Grafana Security Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden Loki and Grafana so that Loki cannot be accessed from the host/publicly, and Grafana is only bound to localhost/127.0.0.1 with custom credentials configured.

**Architecture:** Remove host port exposure for Loki. Restrict Grafana host exposure to `127.0.0.1`. Add Grafana default credential config in environment variables.

**Tech Stack:** Docker Compose, Grafana, Loki.

## Global Constraints
- Port changes must cover both production and development docker compose files (`docker-compose.yml` and `docker-compose.dev.yml`).
- Grafana admin user and password must be configured using standard Grafana environment variables.

---

### Task 1: Update production Docker Compose configuration

**Files:**
- Modify: `docker-compose.yml`

- [ ] **Step 1: Modify Loki service in docker-compose.yml**
  Remove the `ports` mapping block from the `loki` service definition.
  
  ```yaml
    loki:
      image: grafana/loki:latest
      # Remove ports block completely
      volumes:
        - ./observability/loki/loki-config.yml:/etc/loki/local-config.yaml:ro
        - loki_data:/loki
      command: -config.file=/etc/loki/local-config.yaml
      networks:
        - internal
      restart: unless-stopped
  ```

- [ ] **Step 2: Modify Grafana service in docker-compose.yml**
  Update the `ports` mapping block of the `grafana` service definition to bind to `127.0.0.1` only, and add the admin credentials environment variables.
  
  ```yaml
    grafana:
      image: grafana/grafana:latest
      ports:
        - "127.0.0.1:3001:3000"
      environment:
        - GF_SECURITY_ADMIN_USER=admin
        - GF_SECURITY_ADMIN_PASSWORD=${GRAFANA_ADMIN_PASSWORD:-spandan_secure_grafana_2026}
      volumes:
        - ./observability/grafana/provisioning/datasources:/etc/grafana/provisioning/datasources:ro
        - grafana_data:/var/lib/grafana
      networks:
        - internal
      restart: unless-stopped
      depends_on:
        - prometheus
        - loki
  ```

- [ ] **Step 3: Add environment variable to .env.docker**
  Open `.env.docker` and add the `GRAFANA_ADMIN_PASSWORD` variable.
  
  ```ini
  GRAFANA_ADMIN_PASSWORD='spandan_secure_grafana_2026'
  ```

- [ ] **Step 4: Commit**
  ```bash
  git add docker-compose.yml .env.docker
  git commit -m "security: restrict loki and grafana port exposure in production config"
  ```

---

### Task 2: Update development Docker Compose configuration

**Files:**
- Modify: `docker-compose.dev.yml`

- [ ] **Step 1: Modify Loki service in docker-compose.dev.yml**
  Remove the `ports` mapping block from the `loki` service.
  
  ```yaml
    loki:
      image: grafana/loki:latest
      # Remove ports block completely
      volumes:
        - ./observability/loki/loki-config.yml:/etc/loki/local-config.yaml:ro
        - loki_data:/loki
      command: -config.file=/etc/loki/local-config.yaml
      networks:
        - internal
      restart: unless-stopped
  ```

- [ ] **Step 2: Modify Grafana service in docker-compose.dev.yml**
  Update the `ports` mapping block to bind to `127.0.0.1:3001` and add environment variables.
  
  ```yaml
    grafana:
      image: grafana/grafana:latest
      ports:
        - "127.0.0.1:3001:3000"
      environment:
        - GF_SECURITY_ADMIN_USER=admin
        - GF_SECURITY_ADMIN_PASSWORD=${GRAFANA_ADMIN_PASSWORD:-spandan_secure_grafana_2026}
      volumes:
        - ./observability/grafana/provisioning/datasources:/etc/grafana/provisioning/datasources:ro
        - grafana_data:/var/lib/grafana
      networks:
        - internal
      restart: unless-stopped
      depends_on:
        - prometheus
        - loki
  ```

- [ ] **Step 3: Commit**
  ```bash
  git add docker-compose.dev.yml
  git commit -m "security: restrict loki and grafana port exposure in development config"
  ```
