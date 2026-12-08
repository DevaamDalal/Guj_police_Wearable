# Task 3 Report

## Status
DONE

## Changes Made
- Updated `observability/prometheus/prometheus.yml`:
  - Changed `backend` job `metrics_path` from `/api/health` to `/metrics`.
  - Added scrape job `node` targeting `node-exporter:9100`.
  - Added scrape job `cadvisor` targeting `cadvisor:8080`.
- Committed changes as `feat: configure prometheus scraping`.
