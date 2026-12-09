FROM node:20-bookworm AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/oblique-contracts/package.json packages/oblique-contracts/package.json
COPY packages/oblique-api/package.json packages/oblique-api/package.json

RUN npm ci --workspace @eno-machine/oblique-contracts --workspace @eno-machine/oblique-api

COPY packages/oblique-contracts packages/oblique-contracts
COPY packages/oblique-api packages/oblique-api

RUN npm run build -w @eno-machine/oblique-contracts \
  && npm run build -w @eno-machine/oblique-api

FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/oblique-contracts/package.json packages/oblique-contracts/package.json
COPY packages/oblique-api/package.json packages/oblique-api/package.json

RUN npm ci --omit=dev --workspace @eno-machine/oblique-contracts --workspace @eno-machine/oblique-api

COPY --from=build /app/packages/oblique-contracts/dist packages/oblique-contracts/dist
COPY --from=build /app/packages/oblique-api/dist packages/oblique-api/dist

ENV NODE_ENV=production \
    PORT=3001 \
    DATABASE_URL=file:.data/oblique-preview.db \
    APP_BASE_URL=http://localhost:4173 \
    ROOM_SCENE_PROVIDER=seeded \
    OBLIQUE_BODY_LIMIT=16kb

EXPOSE 3001

WORKDIR /app/packages/oblique-api

CMD ["node", "dist/index.js"]
