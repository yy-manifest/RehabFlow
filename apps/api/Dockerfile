# ============================================================
# RehabFlow API — Production Dockerfile
#
# Multi-stage build for minimal image size.
# No dev dependencies in final image.
# No PHI or secrets baked into image.
# ============================================================

# Stage 1: Build
FROM node:25-alpine AS builder

RUN corepack enable && corepack prepare pnpm@9 --activate

WORKDIR /app

# Copy workspace root
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./

# Copy package manifests
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
COPY packages/config/package.json packages/config/
COPY packages/db/package.json packages/db/

# Install all dependencies
RUN pnpm install --frozen-lockfile

# Copy source
COPY packages/ packages/
COPY apps/api/ apps/api/

# Build
RUN pnpm --filter @rehabflow/shared build
RUN pnpm --filter @rehabflow/api build

# Stage 2: Production
FROM node:25-alpine AS production

RUN corepack enable && corepack prepare pnpm@9 --activate

WORKDIR /app

# Copy built artifacts
COPY --from=builder /app/apps/api/dist/ ./dist/
COPY --from=builder /app/apps/api/package.json ./
COPY --from=builder /app/packages/shared/dist/ ./node_modules/@rehabflow/shared/dist/
COPY --from=builder /app/packages/shared/package.json ./node_modules/@rehabflow/shared/
COPY --from=builder /app/packages/db/migrations/ ./migrations/
COPY --from=builder /app/packages/db/scripts/ ./scripts/

# Install production dependencies only
RUN pnpm install --prod --frozen-lockfile 2>/dev/null || npm install --omit=dev

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:4000/health || exit 1

# Non-root user for security
RUN addgroup -g 1001 -S rehabflow && adduser -S -u 1001 rehabflow -G rehabflow
USER rehabflow

EXPOSE 4000

CMD ["node", "dist/server.js"]
