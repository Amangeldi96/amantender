FROM node:24-bookworm-slim
ENV PUPPETEER_SKIP_DOWNLOAD=true DATA_DIR=/data
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends chromium chromium-sandbox ca-certificates fonts-liberation tini gosu && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY *.mjs index.html ./
COPY src ./src
COPY public ./public
RUN npm run build && mkdir -p /data && chown node:node /data

ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["sh","-c","chown node:node /data && exec gosu node node cloud.mjs"]

