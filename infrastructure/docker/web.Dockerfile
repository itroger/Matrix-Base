FROM oven/bun:1.4.5 AS deps
WORKDIR /app
COPY package.json bun.lock turbo.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/ingestion/package.json packages/ingestion/package.json
COPY packages/schemas/package.json packages/schemas/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN bun install --frozen-lockfile

FROM deps AS build
WORKDIR /app
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV API_BASE_URL=http://api:3080
RUN bun --filter @matrix-base/web build

FROM oven/bun:1.4.5 AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV API_BASE_URL=http://api:3080
COPY --from=build --chown=bun:bun /app /app
USER bun
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["bun", "run", "start"]
