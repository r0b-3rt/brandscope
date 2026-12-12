# Backend BrandScope pentru un server pornit permanent (Render, Railway, VPS).
# Conține tot ce cere aplicația: FFmpeg (pregătirea clipurilor pentru AI) și Chromium (PDF-urile rapoartelor).

# ---------- build: compilează TypeScript ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ---------- run: doar ce trebuie la rulare ----------
FROM node:22-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg chromium fonts-dejavu-core ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
    PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium \
    STORAGE_DIR=/data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# Folderul pentru fișiere (clipuri, cadre, PDF-uri). Pe Railway / Render aici se montează volumul persistent.
# Volumul e montat cu drepturi de root, deci procesul rulează ca root ca să poată scrie în el.
RUN mkdir -p /data
EXPOSE 4000
CMD ["node", "dist/server.js"]
