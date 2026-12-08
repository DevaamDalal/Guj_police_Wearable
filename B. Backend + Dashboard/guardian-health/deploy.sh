#!/usr/bin/env bash

set -euo pipefail

echo "$(date --utc +%FT%TZ): Starting deployment"

# Pull latest code
git pull

# Build new images
echo "$(date --utc +%FT%TZ): Building images..."
docker compose build --parallel

# Count currently running backend containers
OLD_CONTAINERS=$(docker compose ps -q backend)

echo "$(date --utc +%FT%TZ): Scaling backend to 2 replicas..."
docker compose up -d --no-deps --scale backend=2 backend

echo "$(date --utc +%FT%TZ): Waiting for new backend to become healthy..."

# Wait up to 120s for two healthy containers
for i in {1..120}; do
    HEALTHY_COUNT=$(
        docker compose ps -q backend \
        | xargs -r docker inspect \
        --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' \
        | grep -c healthy || true
    )

    if [ "$HEALTHY_COUNT" -ge 2 ]; then
        echo "$(date --utc +%FT%TZ): New backend healthy"
        break
    fi

    sleep 1
done

if [ "$HEALTHY_COUNT" -lt 2 ]; then
    echo "Deployment failed: new container never became healthy"
    exit 1
fi

echo "$(date --utc +%FT%TZ): Removing old backend replica..."

CURRENT_CONTAINERS=$(docker compose ps -q backend)

for OLD in $OLD_CONTAINERS; do
    if echo "$CURRENT_CONTAINERS" | grep -q "$OLD"; then
        docker rm -f "$OLD"
    fi
done

echo "$(date --utc +%FT%TZ): Scaling back to 1 replica..."
docker compose up -d --no-deps --scale backend=1 backend

echo "$(date --utc +%FT%TZ): Reloading Caddy..."

CADDY_CONTAINER=$(docker compose ps -q caddy)

docker exec "$CADDY_CONTAINER" caddy reload \
    -c /etc/caddy/Caddyfile

echo "$(date --utc +%FT%TZ): Deployment complete"