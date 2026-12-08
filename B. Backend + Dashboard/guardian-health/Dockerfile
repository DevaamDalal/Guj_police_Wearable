# Multi-stage build for React frontend

# =========================
# Stage 1: Build
# =========================
FROM oven/bun:1.3 AS builder

WORKDIR /app

# Copy dependency manifests
COPY package.json bun.lockb* ./

# Install dependencies
RUN bun install --frozen-lockfile

# Copy source code
COPY index.html ./
COPY tsconfig*.json ./
COPY vite.config.ts ./
COPY tailwind.config.ts ./
COPY postcss.config.js ./

COPY src ./src
COPY public ./public

# Build app
RUN bun run build


# =========================
# Stage 2: Runtime
# =========================
FROM alpine:latest

WORKDIR /app

# Copy built assets
COPY --from=builder /app/dist ./dist

# Optional precompression
RUN apk add --no-cache gzip && \
    find ./dist -type f \( -name "*.js" -o -name "*.css" -o -name "*.html" \) \
    ! -name "*.gz" -exec gzip -9 -k {} \; || true && \
    apk del gzip

CMD ["sh", "-c", "echo 'Frontend assets ready'"]