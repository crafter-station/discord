FROM oven/bun:alpine AS base
WORKDIR /app

# ─── deps ───────────────────────────────────────────────────────────────────
FROM base AS deps
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

# ─── build ──────────────────────────────────────────────────────────────────
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build

# ─── runner ─────────────────────────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production
# Don't run as root.
RUN addgroup --system --gid 1001 bunjs && adduser --system --uid 1001 bot
USER bot

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./package.json

# A Gateway bot serves no HTTP; no EXPOSE needed. It just needs to stay running.
CMD ["bun", "run", "dist/index.mjs"]
