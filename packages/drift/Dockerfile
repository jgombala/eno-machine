FROM node:20-bookworm

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    bash \
    ca-certificates \
    supercollider-language \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/drift/package.json packages/drift/package.json

RUN npm ci --workspace @eno-machine/drift

COPY packages/drift packages/drift

WORKDIR /app/packages/drift

RUN npm run build

ENV PORT=3000 \
    CPS=1.0 \
    OSC_HOST=127.0.0.1 \
    OSC_PORT=57120 \
    OSC_CONTROL_PORT=57130 \
    DIRT_OSC_PORT=57120 \
    DIRT_CONTROL_PORT=57130 \
    SAMPLE_CACHE_DIR=/var/lib/drift/sample-cache \
    LOG_LEVEL=info \
    NODE_ENV=production

EXPOSE 3000 57120/udp 57130/udp

CMD ["bash", "scripts/runtime-entrypoint.sh"]
