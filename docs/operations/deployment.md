# Deployment

Matrix-Base deploys as a stateless API container, a stateless Web container, a separate
worker process, and managed PostgreSQL (with pgvector), optionally Valkey and
Meilisearch, and Matrix-Agent.

## Container images

Multi-stage Dockerfiles live in `infrastructure/docker/`:

```sh
docker build -f infrastructure/docker/api.Dockerfile -t matrix-base-api:local .
docker build -f infrastructure/docker/web.Dockerfile -t matrix-base-web:local .
```

- **API image**: installs workspace dependencies, bundles `apps/api/src/index.ts` with
  `bun build`, and runs `dist/index.js` in `oven/bun:1.4.5` as the non-root `bun` user,
  listening on `0.0.0.0:3080`.
- **Web image**: installs dependencies, runs the Next.js production build with
  `API_BASE_URL` pointing at the API service, and starts with `bun run start` on port
  3000.

## Required services

- PostgreSQL 18 with the `vector` extension (authoritative data).
- Optional Valkey 8 (shared cache and distributed rate limits; unset uses in-process
  memory rate limits).
- Optional Meilisearch 1.16 (derived keyword index; unset uses PostgreSQL-backed catalog
  search).
- Matrix-Agent gateway (assistant and production neural embeddings).
- Optional OpenTelemetry OTLP collector.

## First deployment and upgrades

1. Configure environment from `.env.production.example` (secrets from a secret manager).
2. Run migrations with the API image or workspace: `bun run db:migrate`.
3. Verify storage constraints: `bun run db:verify`.
4. Import and publish verified catalog data as needed with `bun run catalog:import`
   (dry-run first with `bun run catalog:diff`), or submit pending revisions from
   `@matrix-base/ingestion` for separate review.
5. Rebuild derived indexes after restore or embedding model changes:
   `bun run search:reindex` (when Meilisearch is configured) and
   `bun run semantic:reindex`.
6. Start API, Web, and worker processes with the same configuration.

Run the worker as a separate long-lived process:

```sh
bun run worker
```

It requires `DATABASE_URL`, `MEILI_URL` if search is enabled, embedding provider
configuration, job schedule variables, and `INGESTION_TOKEN`/`API_BASE_URL` for ingestion
jobs.

## Probes and shutdown

- Liveness: `GET /health` -> `200 { status: "ok", service: "matrix-base-api" }`.
- Readiness: `GET /ready` -> `200 { status: "ready" }` or `503` when PostgreSQL/pgvector
  is unavailable or the process is draining.
- Dependency detail: `GET /api/v1/status`.
- On `SIGTERM`/`SIGINT` the API stops accepting new connections, flips readiness to
  unavailable, waits up to `SHUTDOWN_TIMEOUT_MS` for in-flight requests, then closes
  telemetry, rate-limit store, cache client, and database.

## Reverse proxy notes

- Preserve `x-request-id`, `traceparent`, `tracestate`, and `Authorization` headers.
- Disable response buffering for `/api/v1/assistant/stream` so SSE events stream
  incrementally.
- Route both `/api/v1/*` and `/api/auth/*` to the API through the Web same-origin proxy
  (or directly to the API with matching auth/cookie configuration).

## CI

`.github/workflows/ci.yml` runs:

- verify: frozen install, OpenAPI check, Biome, typecheck, unit tests, TypeScript
  ingestion tests, streaming check, build, and size budget;
- integration: PostgreSQL/Valkey/Meilisearch services, migrations, unified verification
  targets (`bun run verify ...`), and status checks;
- e2e: migrations, catalog imports, index rebuilds, production build, Playwright, and
  strict data audit.
