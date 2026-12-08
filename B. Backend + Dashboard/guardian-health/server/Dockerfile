# Multi-stage build for Hono/Bun backend
# Stage 1: Build & Dependencies
FROM oven/bun:latest AS builder

WORKDIR /app

# Copy dependency files from server build context
# Support both bun.lock and bun.lockb
COPY package.json bun.lock* ./

# Install dependencies
RUN bun install

# Copy server source (build context should be the server/ folder)
COPY . .

# Stage 2: Runtime (Bun-only image, minimal size)
FROM oven/bun:1.3-alpine

WORKDIR /app

# Set production environment
ENV NODE_ENV=production

# Copy node_modules and source from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app .

# Ensure .env exists (no-op if provided via volumes)
RUN if [ ! -f .env ]; then touch .env; fi

RUN chown -R bun:bun /app
USER bun

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD bun --eval "const res = await fetch('http://localhost:3000/api/health').catch(e => ({status: 500})); process.exit(res.status === 200 ? 0 : 1);" || exit 1

# Start the application
CMD ["bun", "run", "start.ts"]
