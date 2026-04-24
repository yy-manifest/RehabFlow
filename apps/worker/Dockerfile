# ============================================================
# RehabFlow Worker — Production Dockerfile
#
# BullMQ background workers for care evaluation,
# approval timeouts, and missed session detection.
# No PHI in Redis payloads.
# ============================================================

FROM node:20-alpine AS builder

RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY apps/worker/package.json apps/worker/
COPY packages/shared/package.json packages/shared/
COPY packages/config/package.json packages/config/

RUN pnpm install --frozen-lockfile

COPY packages/ packages/
COPY apps/worker/ apps/worker/

RUN pnpm --filter @rehabflow/shared build
RUN pnpm --filter @rehabflow/worker build

FROM node:20-alpine AS production

RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /app

COPY --from=builder /app/apps/worker/dist/ ./dist/
COPY --from=builder /app/apps/worker/package.json ./
COPY --from=builder /app/packages/shared/dist/ ./node_modules/@rehabflow/shared/dist/
COPY --from=builder /app/packages/shared/package.json ./node_modules/@rehabflow/shared/

RUN pnpm install --prod --frozen-lockfile 2>/dev/null || npm install --omit=dev

RUN addgroup -g 1001 -S rehabflow && adduser -S -u 1001 rehabflow -G rehabflow
USER rehabflow

CMD ["node", "dist/index.js"]
