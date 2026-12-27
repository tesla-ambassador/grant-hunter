# --- Dependencies ---
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# --- Worker: processes scrape jobs; ships Chromium for JS-rendered sites ---
FROM deps AS worker
RUN apk add --no-cache chromium nss freetype harfbuzz ttf-freefont
ENV CHROMIUM_PATH=/usr/bin/chromium-browser
COPY . .
USER node
CMD ["npx", "tsx", "scripts/worker.ts"]

# --- Build the Next.js app ---
FROM deps AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# --- Runtime: minimal standalone server ---
FROM node:24-alpine AS app
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=builder /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
