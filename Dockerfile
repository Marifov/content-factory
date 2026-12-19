# CONTENT FACTORY — one image for web, worker and bot (see docker-compose.yml)
#   docker compose up -d --build
# NOTE: not yet built in CI. Verified pieces: the same Node/ffmpeg/espeak/Chrome
# stack on a Linux host. Build once and run `npm run test:render` inside the image.
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg espeak-ng ca-certificates \
      libnss3 libdbus-1-3 libatk1.0-0 libgbm-dev libasound2 libxrandr2 libxkbcommon-dev \
      libxfixes3 libxcomposite1 libxdamage1 libatk-bridge2.0-0 libpango-1.0-0 libcairo2 libcups2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/schema/package.json packages/schema/
COPY packages/render-core/package.json packages/render-core/
COPY packages/store/package.json packages/store/
COPY packages/orchestrator/package.json packages/orchestrator/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY apps/bot/package.json apps/bot/
RUN npm ci

COPY . .
# Remotion's pinned headless Chrome, downloaded at build time (not at render time)
RUN cd packages/render-core && node -e "require('@remotion/renderer').ensureBrowser().then(()=>console.log('browser ok'))"
RUN npm run build:web

RUN useradd -m cf && mkdir -p /data && chown -R cf /app /data
USER cf
ENV CF_DATA_DIR=/data NODE_ENV=production
EXPOSE 3000
CMD ["npm", "run", "start:web"]
