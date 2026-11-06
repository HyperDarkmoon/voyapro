FROM node:24-alpine AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
# Keep builds reproducible, but tolerate lockfiles regenerated on another OS
# (npm optional dependency entries differ between Windows and Linux).
RUN npm ci --no-audit --no-fund \
    || npm install --no-audit --no-fund

FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=768 \
    RAYON_NUM_THREADS=2
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN node node_modules/next/dist/bin/next typegen \
    && npm run typecheck \
    && npm run lint \
    && node scripts/verify-business.cjs \
    && node scripts/verify-umrah-copilot.cjs \
    && node scripts/verify-finance-charts.cjs \
    && node scripts/verify-stripe-demo.cjs \
    && node scripts/verify-localization.cjs \
    && npm run test:offline \
    && VOYAPRO_TYPES_CHECKED=1 npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
