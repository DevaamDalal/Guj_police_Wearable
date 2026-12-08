# Docker Deployment Guide

Spandan containerized architecture using Docker Compose with Caddy reverse proxy, Bun backend, and PostgreSQL + Redis services.

## Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│                    Host Machine                      │
│                                                      │
│  ┌──────────────────────────────────────────┐      │
│  │            Docker Compose                 │      │
│  │                                           │      │
│  │  ┌─────────────────────────────────────┐ │      │
│  │  │         Caddy (Port 80/443)         │ │      │
│  │  │  - Reverse Proxy & Static Web Server│ │      │
│  │  │  - Routes / → Frontend              │ │      │
│  │  │  - Routes /api/* → Backend          │ │      │
│  │  │  - Compression (gzip, zstd)         │ │      │
│  │  │  - SSL/TLS (Let's Encrypt ready)    │ │      │
│  │  └─────────────────────────────────────┘ │      │
│  │           ↓↓↓ Internal Network ↓↓↓        │      │
│  │  ┌──────────────┐  ┌──────────────┐      │      │
│  │  │   Backend    │  │   Backend    │      │      │
│  │  │ (Scalable)   │  │ (Scalable)   │      │      │
│  │  │  Port 3000   │  │  Port 3000   │      │      │
│  │  └──────────────┘  └──────────────┘      │      │
│  │       ↓                  ↓                │      │
│  │  ┌──────────────────────────────┐        │      │
│  │  │     PostgreSQL (Port 5432)   │        │      │
│  │  │     Redis (Port 6379)        │        │      │
│  │  └──────────────────────────────┘        │      │
│  └───────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────┘
```

## Prerequisites

- Docker Desktop (or Docker + Docker Compose installed)
- Git (for cloning the repository)
- 2+ GB free disk space (images + volumes)

## Quick Start

### 1. Clone Repository

```bash
git clone <repo-url>
cd spandan
```

### 2. Configure Environment

Copy and edit the environment template:

```bash
# Copy .env.example to .env if not already present
cp .env.example .env

# Optional: Configure PostgreSQL credentials
cat >> .env << 'EOF'
POSTGRES_USER=spandan
POSTGRES_PASSWORD=changeme
POSTGRES_DB=spandan
EOF
```

### 3. Build and Start

```bash
# Build all images and start services
docker compose build
docker compose up -d

# Wait for services to become healthy (30-60 seconds)
docker compose ps

# Check logs
docker compose logs -f
```

### 4. Verify Deployment

```bash
# Frontend (browser)
open http://localhost

# API Health Check
curl http://localhost/api/health
# Expected: { "ok": true }

# Cache Demonstration (check X-Cache header)
curl -v http://localhost/api/personnel
# First request: X-Cache: MISS
# Second request (within 60s): X-Cache: HIT
```

## Common Commands

### View Logs

```bash
# All services
docker compose logs -f

# Specific service
docker compose logs -f backend
docker compose logs -f postgres
docker compose logs -f caddy
```

### Stop Services

```bash
# Stop (preserves volumes)
docker compose down

# Stop and remove volumes
docker compose down -v
```

### Restart Services

```bash
# Restart all services
docker compose restart

# Restart specific service
docker compose restart backend
```

### Enter Service Container

```bash
# Backend shell
docker compose exec backend sh

# PostgreSQL psql
docker compose exec postgres psql -U spandan -d spandan

# Redis CLI
docker compose exec redis redis-cli
```

### View Service Status

```bash
# Show all services and health status
docker compose ps

# Show resource usage
docker stats

# Inspect service (detailed info)
docker compose exec backend env
```

## Scaling Backend

Scale the backend to multiple replicas (Caddy automatically load-balances via DNS):

```bash
# Start 3 backend instances
docker compose up --scale backend=3 -d

# Verify all instances are running
docker compose ps

# View Caddy load-balancing requests
docker compose logs -f caddy
```

Backend scaling works because:
- Docker Compose service DNS (`backend:3000`) resolves to all replicas
- Caddy reverse_proxy automatically round-robins across all IPs
- Each backend shares the same PostgreSQL and Redis instances

## Database Migrations

If using Drizzle ORM migrations:

```bash
# Run migrations (from within backend container or using docker compose exec)
docker compose exec backend bun drizzle-kit push

# Or via db init script
docker compose exec backend sh server/scripts/init-db.sh
```

## Redis Caching

The `/api/personnel` endpoint demonstrates cache-aside pattern:

```bash
# First request (cache miss)
curl -v http://localhost/api/personnel
# Response includes: X-Cache: MISS

# Subsequent requests within 60s (cache hit)
curl -v http://localhost/api/personnel
# Response includes: X-Cache: HIT

# Inspect cached data (inside Redis container)
docker compose exec redis redis-cli
> GET "personnel:${USER_ID}:all"
> TTL "personnel:${USER_ID}:all"
```

To clear cache:

```bash
docker compose exec redis redis-cli FLUSHALL
```

## Performance Optimization

### Asset Caching

Caddy automatically applies caching headers:
- **Immutable assets** (hashed filenames in `/assets/`): `Cache-Control: max-age=31536000`
- **Other static files**: `Cache-Control: max-age=3600`
- **HTML files**: `Cache-Control: must-revalidate` (no cache)

### Compression

Caddy compresses responses using:
- **gzip** (default, wide browser support)
- **zstd** (next-gen, better compression ratio)

Client browsers auto-negotiate; no manual configuration needed.

### Backend Performance

- **Redis caching**: Reduces database load for frequently accessed data
- **Multi-stage Docker builds**: Minimal image sizes
- **Alpine Linux**: Lightweight base images (postgres:16-alpine, redis:7-alpine)
- **Production installs**: Only production dependencies in runtime images

## Troubleshooting

### Services Not Starting

```bash
# Check Docker daemon is running
docker ps

# Review logs for errors
docker compose logs

# Verify port availability (80, 443, 5432, 6379 not in use)
lsof -i :80
lsof -i :443
```

### Backend Health Check Failing

```bash
# Check backend logs
docker compose logs backend

# Manually test health endpoint
docker compose exec backend sh -c 'wget -O- http://localhost:3000/api/health'

# Verify Redis and PostgreSQL connectivity
docker compose exec backend bun -e "
  import { getRedisClient } from './lib/redis';
  const redis = await getRedisClient();
  console.log('Redis:', redis ? 'OK' : 'FAILED');
"
```

### Database Connection Issues

```bash
# Verify PostgreSQL is healthy
docker compose exec postgres pg_isready -U spandan

# Check database exists
docker compose exec postgres psql -U spandan -l

# Connect to database
docker compose exec postgres psql -U spandan -d spandan
```

### Caddy Proxy Issues

```bash
# Test backend connectivity from Caddy container
docker compose exec caddy curl -v http://backend:3000/api/health

# Check Caddy logs
docker compose logs caddy

# Verify Caddyfile syntax
docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile
```

### Clear Cache and Rebuild

```bash
# Remove all containers and volumes
docker compose down -v

# Rebuild from scratch
docker compose build --no-cache
docker compose up -d
```

## Environment Variables

### .env File

```bash
# PostgreSQL
POSTGRES_USER=spandan
POSTGRES_PASSWORD=password
POSTGRES_DB=spandan

# Backend (optional, auto-configured in compose)
API_PORT=3000
NODE_ENV=production
REDIS_URL=redis://redis:6379

# Frontend (optional, auto-configured in vite.config.ts)
VITE_API_PROXY_TARGET=http://localhost:3000
```

### Per-Service Overrides

Override environment variables for specific services:

```bash
# Set backend port
docker compose run -e API_PORT=3001 backend

# Set database
docker compose run -e DATABASE_URL=postgresql://... backend
```

## Production Deployment Considerations

### 1. Enable HTTPS

Uncomment Caddy ACME configuration in `docker-compose.yml`:

```yaml
caddy:
  environment:
    CADDY_ACME_EMAIL: admin@yourdomain.com
```

Then configure your domain in `Caddyfile`:

```
https://yourdomain.com {
    # Your domain automatically gets SSL via Let's Encrypt
}
```

### 2. Persistent Redis (Optional)

Uncomment redis_data volume in `docker-compose.yml`:

```yaml
volumes:
  redis_data:
    driver: local

services:
  redis:
    volumes:
      - redis_data:/data
```

### 3. Backup PostgreSQL

```bash
# Create backup
docker compose exec postgres pg_dump -U spandan spandan > backup.sql

# Restore from backup
docker compose exec -T postgres psql -U spandan spandan < backup.sql
```

### 4. Resource Limits

Add resource limits to `docker-compose.yml`:

```yaml
services:
  backend:
    deploy:
      resources:
        limits:
          cpus: '1'
          memory: 512M
        reservations:
          cpus: '0.5'
          memory: 256M
```

### 5. Monitoring & Logging

Extend with monitoring stack:

```bash
# View real-time resource usage
docker stats

# Export logs
docker compose logs > docker.log

# JSON-formatted logs from Caddy
docker compose logs caddy --no-log-prefix --timestamps=false | jq -R 'fromjson?'
```

## Architecture Details

### Networking

- **Public Network**: Caddy exposed to host (ports 80/443)
- **Internal Network**: Backend, PostgreSQL, Redis (isolated, no host exposure)
- **Service DNS**: All containers can resolve each other by service name (e.g., `backend:3000`)

### Multi-Stage Builds

**Frontend** (`Dockerfile`):
1. Stage 1: Node.js → Build React app → Output to `dist/`
2. Stage 2: Alpine Linux → Copy `dist/` → Ready for serving

**Backend** (`server/Dockerfile`):
1. Stage 1: Bun → Install dependencies → Copy source
2. Stage 2: Bun Alpine → Runtime only → Copy artifacts → Start app

### Load Balancing

Caddy automatically load-balances across multiple backend replicas:

```hcl
reverse_proxy http://backend:3000 {
    health_uri /health
    health_interval 10s
}
```

Docker Compose DNS resolves `backend:3000` to all running replicas; Caddy round-robins.

## File Structure

```
.
├── Dockerfile                 # Frontend multi-stage build
├── Caddyfile                  # Caddy reverse proxy config
├── docker-compose.yml         # Main compose file
├── .env.example               # Environment template
├── src/                       # React frontend source
├── server/
│   ├── Dockerfile             # Backend multi-stage build
│   ├── .env.example           # Backend env template
│   ├── index.ts               # Hono app entry
│   ├── start.ts               # Server startup
│   ├── lib/
│   │   ├── cache.ts           # Cache-aside utility
│   │   ├── redis.ts           # Redis client
│   │   ├── db.ts              # Database client
│   │   └── schema.ts          # Drizzle schema
│   ├── routes/                # API route handlers
│   ├── controllers/           # Business logic
│   └── services/              # Service layer
└── nginx/                     # (Replaced by Caddy; can be removed)
```

## Support & Debugging

For additional help:

```bash
# Check Docker version
docker version

# Check Docker Compose version
docker compose version

# Check system resources
docker system df

# Clean up unused resources
docker system prune
```

---

**Last Updated**: May 6, 2026  
**Docker Compose Version**: 3.9  
**Stack**: Caddy, Hono/Bun, PostgreSQL 16, Redis 7, Node 20
