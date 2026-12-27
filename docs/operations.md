# Operations, Security and Recovery Guide

This guide covers configuration layering, production containers, observability, rate limiting, and backup/restore drills for MatrixBase.

## Configuration layering

| Layer               | File / source                          | Purpose                                                                                                          |
| ------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Local development   | `.env` copied from `.env.example`      | Loopback Compose services, development-only credentials                                                          |
| Production template | `.env.production.example`              | Placeholder variables and required production settings                                                           |
| Secrets             | Deployment secret manager / CI secrets | Real database passwords, `BETTER_AUTH_SECRET`, `MEILI_MASTER_KEY`, `REVIEWER_TOKENS`, `INGESTION_TOKEN`, S3 keys |

Rules:

- Never commit `.env` or populated `.env.*` files; only templates are tracked.
- `BETTER_AUTH_SECRET` must be at least 32 characters; Better Auth fails closed with `503 AUTH_UNAVAILABLE` when unset or short.
- `REVIEWER_TOKENS` and `INGESTION_TOKEN` are optional and fail closed: write endpoints return `401` without valid credentials.
- Derived services are disposable: Valkey cache entries expire within TTL and are generation-scoped; Meilisearch is rebuilt from PostgreSQL with `bun run search:reindex`, and pgvector semantic embeddings are rebuilt with `bun run semantic:reindex`.
- `API_HOST` defaults to `127.0.0.1` locally; containers set `API_HOST=0.0.0.0`.

## Production containers

Multi-stage Dockerfiles live in `infrastructure/docker/`:

```sh
docker build -f infrastructure/docker/api.Dockerfile -t matrixbase-api:local .
docker build -f infrastructure/docker/web.Dockerfile -t matrixbase-web:local .
```

- **API image**: installs workspace dependencies, bundles `apps/api/src/index.ts` with `bun build`, and ships only `dist/index.js` into `oven/bun:1.4.5` (non-root `bun` user, exposes `3080`).
- **Web image**: builds the Next.js production bundle and runs `bun run start` from `apps/web` on port `3000` with `API_BASE_URL` pointing at the API service.
- The worker is a separate process using the same repository/bundle: run `bun run worker` with the same `DATABASE_URL`, `MEILI_*`, and `JOBS_*` variables (or point the command at the deployed workspace in your platform).
- `apps/web` never connects to PostgreSQL directly; all data and auth traffic flows through `API_BASE_URL` via Next Route Handler proxies.

Health endpoints:

- API liveness: `GET /health`
- API readiness (PostgreSQL + pgvector): `GET /ready`; returns `503 { "status": "unavailable" }` when the database probe fails and immediately after the process begins graceful shutdown draining.
- API dependency status: `GET /api/v1/status` returns `{ status, checkedAt, dependencies }` with `ok`, `degraded` (optional dependency down) or `unavailable` (required dependency down) and per-dependency latency. Probe failures are masked; configured probes cover PostgreSQL (required), Meilisearch and Valkey (optional).
- Web: `/`

Graceful shutdown: on `SIGTERM`/`SIGINT` the API flips readiness to `503`, stops accepting new connections, waits up to `SHUTDOWN_TIMEOUT_MS` (default `10000`) for in-flight requests to drain, force-closes any remaining connections, then closes telemetry, the rate-limit store, the cache client and the database (each closer isolated from failures).

## Observability and structured logging

- Request logging is implemented by Hono middleware in `apps/api/src/app.ts`: every API request emits a JSON log event with `requestId`, `method`, `path`, `status`, `durationMs`, `errorCode?`, and `traceId?`.
- `x-request-id` is propagated: clients may supply a safe ID (`[a-zA-Z0-9._-]{8,128}`), otherwise the API generates a UUID and returns it. The Web proxy forwards `x-request-id` and W3C `traceparent`/`tracestate` headers to the API, and returns the upstream `x-request-id`.
- Web proxy/server errors emit structured JSON logs from `apps/web/lib/logger.ts` (`matrixbase-web`).
- OpenTelemetry spans (`matrixbase-api`) are created for API requests when telemetry is enabled, using `@opentelemetry/sdk-node` + OTLP HTTP exporter:
  - `OTEL_ENABLED=true` or `OTEL_EXPORTER_OTLP_ENDPOINT` enables tracing.
  - Optional `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` overrides the trace URL.
  - The worker starts telemetry with service name `matrixbase-worker` when configured.
- Rate limiting uses fixed windows keyed by client IP (`x-forwarded-for` first hop / `x-real-ip`):
  - Defaults: 600 requests/min global, 30/min on `/api/auth/*`, 120/min on non-GET/HEAD requests, 20/min on `/api/v1/assistant`.
  - Override with `RATE_LIMIT_MAX_REQUESTS`, `RATE_LIMIT_AUTH_MAX`, `RATE_LIMIT_WRITE_MAX`, `RATE_LIMIT_ASSISTANT_MAX`.
  - `RATE_LIMIT_STORE=valkey` (default when `VALKEY_URL` is set) shares atomic `INCR` counters across API instances with key TTLs bound to the window; `RATE_LIMIT_STORE=memory` keeps per-process counters. If Valkey is unreachable, instances log one warning and fall back to local in-memory limits for a short cooldown instead of failing requests.
  - Rejections return `429 RATE_LIMITED` with `Retry-After` and `X-RateLimit-*` headers.
- Request timeouts: API routes (excluding `/health` and `/ready`) fail with `504 REQUEST_TIMEOUT` after `REQUEST_TIMEOUT_MS` (default `30000`; `0` disables) so hung upstream search/AI calls cannot pin connections indefinitely.
- Security headers: API sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`, and `Cache-Control` on evidence downloads; Web sets equivalent headers in `next.config.ts` and disables `X-Powered-By`.

## Backup and restore drill

Authoritative state is **PostgreSQL** plus **raw evidence objects** (local archive or S3-compatible bucket). Valkey and Meilisearch are derived and do not require backups; rebuild/search cache after restore.

### Backup

```sh
# 1. Logical PostgreSQL dump (custom format, compressed)
docker compose exec -T postgres pg_dump -U matrixbase -Fc matrixbase \
  > backups/matrixbase-$(date -u +%Y%m%dT%H%M%SZ).dump

# 2. Evidence archive (skip if using S3-compatible storage with versioning/replication)
tar -czf backups/evidence-$(date -u +%Y%m%dT%H%M%SZ).tar.gz .matrixbase/evidence

# 3. For S3-compatible storage use your provider's sync/versioning, e.g.:
# aws --endpoint-url "$EVIDENCE_S3_ENDPOINT" s3 sync s3://matrixbase-evidence/ ./evidence-backup/
```

### Restore drill (run quarterly or before schema releases)

1. Start clean data services: `bun run db:up`.
2. Restore PostgreSQL into a fresh database/user (or `pg_restore --clean --if-exists` if replacing):

   ```sh
   docker compose exec -T postgres createdb -U matrixbase matrixbase_restore
   docker compose exec -T postgres pg_restore -U matrixbase -d matrixbase_restore --no-owner --exit-on-error \
     < backups/matrixbase-<timestamp>.dump
   ```

   Then point `DATABASE_URL` at the restored database (or restore in place after stopping API/worker).
3. Restore evidence objects to `.matrixbase/evidence` or the configured S3 bucket.
4. Run migrations idempotently if needed: `bun run db:migrate`.
5. Rebuild derived search/semantic indexes and verify integrity:

   ```sh
   bun run search:reindex
   bun run semantic:reindex
   bun run db:verify
   bun run search:verify     # optional fixture test; cleans up after itself
   bun run semantic:verify   # optional semantic/assistant verification against published records (uses configured EMBEDDING_PROVIDER)
   ```

6. Start API/worker, check `GET /ready` returns `200`, `GET /api/v1/catalog/gpus` returns published records, and evidence downloads match stored SHA-256 checksums (`GET /api/v1/evidence/:id`).
7. Record the drill date, dump size, restore duration, and any checksum mismatches.

### Notes

- `evidence_artifacts` metadata lives in PostgreSQL and cascades with revisions; objects in the evidence store are immutable snapshots keyed by revision/artifact UUID.
- Verify the dump is recent before restoring; keep at least one off-host copy in production.
- After restoring, run `bun run search:reindex` and `bun run semantic:reindex` before enabling search/AI traffic because both indexes are derived from published PostgreSQL records only.
- The grounded AI assistant is optional and fail-closed: it returns `503 AI_UNAVAILABLE` until `MATRIX_AGENT_URL`, `MATRIX_AGENT_TOKEN`, and `AI_MODEL` are configured. Semantic embeddings default to the deterministic offline hashing provider; set `EMBEDDING_PROVIDER=matrix-agent` with `AI_EMBEDDING_MODEL` (`provider:model`) for neural embeddings routed through Matrix-Agent, then run `bun run semantic:reindex` (the content hash includes the embedding model name, so changing models re-embeds changed rows).

### Automated backup/restore, stress and soak drills

The manual drills above are scripted so they can be executed against a local Compose stack or a disposable staging environment:

```sh
bun run ops:backup-drill              # human-readable restore drill result
bun run ops:backup-drill -- --json    # JSON report
bun run ops:stress -- --duration 15 --concurrency 20
bun run ops:soak -- --duration 3600 --interval 60 --concurrency 8
```

- `ops:backup-drill` runs `pg_dump --format=custom`, restores into a temporary database, re-applies migrations idempotently, runs `db:verify` constraints against the restored copy, compares every public table's row count and ordered content digest with the source, confirms the pgvector extension, verifies a local evidence archive when present, and drops the temporary database in all cases. It requires PostgreSQL client tools (`pg_dump`, `pg_restore`, `psql`) and a role allowed to create temporary databases. S3 evidence backups remain provider-side responsibility.
- `ops:stress` and `ops:soak` start the real API process on a dedicated port with generous rate limits unless `--base-url` targets an already-running environment, then exercise liveness/readiness, dependency status, catalog lists/details, revisions listing, Meilisearch keyword search and (for local embeddings unless `--allow-ai` is set) semantic search. They report throughput, error rate, p50/p95/p99/max latency per endpoint, API RSS samples, post-load readiness and graceful shutdown exit code. Soak mode checks steady-state RSS growth after the first sampling interval against `--max-rss-growth-mb` (default 64 MB) instead of counting initial runtime allocation. Both exit non-zero on request errors, failed readiness or soak memory regressions.
- For production validation, point `--base-url` at staging and use a longer soak (at least 1 hour, optionally 24 hours for release candidates) with rate limits matching production; review the endpoint latency and RSS timeline before promotion.

Recorded local drill results (2026-12-20 UTC, local Compose PostgreSQL 18 + pgvector, Valkey 8, Meilisearch 1.16, sample catalog):

- Backup/restore: 148,085-byte dump restored; 23 tables / 149 rows matched by count and content digest; migrations re-applied idempotently; storage constraints and pgvector verified; temporary database dropped; evidence archive skipped (local evidence directory empty).
- Stress (8 s, concurrency 16): 132,388 requests, 16,542.9 req/s, 0 errors, p50 0.92 ms / p95 1.69 ms / p99 2.25 ms / max 17.50 ms, ready after load, graceful stop exit 0.
- Soak (20 s, concurrency 6): 199,688 requests, 9,983.8 req/s, 0 errors, p50 0.55 ms / p95 1.12 ms / p99 1.48 ms, ready after load, steady-state RSS growth 19.4 MB (98.6 MB total including initial runtime allocation), graceful stop exit 0.

## AI production readiness, cost and rate-limit verification

Local development and CI default to `EMBEDDING_PROVIDER=local` (`local-hash-v1-768`), a deterministic offline hashing provider that is **not** suitable for production semantic quality. The grounded assistant fails closed with `503 AI_UNAVAILABLE` until `MATRIX_AGENT_URL`, `MATRIX_AGENT_TOKEN`, and `AI_MODEL` are configured.

Production configuration checklist:

1. Configure the Matrix-Agent AI Gateway and neural embedding model:
   - `MATRIX_AGENT_URL=http://127.0.0.1:8787` (gateway origin only, no `/v1` suffix) and `MATRIX_AGENT_TOKEN`
   - `EMBEDDING_PROVIDER=matrix-agent`
   - `AI_EMBEDDING_MODEL=local-embedding:mlx-community/embeddinggemma-2-8bit` (or another `provider:model` producing 768-dimension vectors; dimensions are validated on every embed call)
   - Note: upgrading through migration `0010` (`vector(1536)` → `vector(768)`) truncates `semantic_documents`; run `bun run semantic:reindex` immediately after `bun run db:migrate`.
2. Configure the assistant model and cost controls:
   - `AI_MODEL=openai:gpt-4o-mini` (explicit `provider:model`)
   - `AI_MAX_OUTPUT_TOKENS=400` caps each completion
   - `AI_INPUT_COST_PER_1M_TOKENS` and `AI_OUTPUT_COST_PER_1M_TOKENS` enable cost estimation in usage logs and strict evaluation gates
   - `RATE_LIMIT_ASSISTANT_MAX=20` (requests/min per client IP; distributed through Valkey when `RATE_LIMIT_STORE=valkey` / `VALKEY_URL` is set, with local fallback)
3. Rebuild semantic embeddings with the production model and evaluate:

   ```sh
   bun run semantic:reindex
   bun run ai:evaluate -- --strict
   ```

`bun run ai:evaluate` is the bilingual production readiness report. Note that `/api/v1/status` probes Matrix-Agent's unauthenticated `GET /health/ready` (`ok && gatewayEnabled`) to avoid triggering remote catalog refreshes on status checks; `MATRIX_AGENT_TOKEN` matching and model availability are verified by `bun run ai:evaluate -- --strict` and live requests. It:

- probes the configured embedding provider (dimensions, finite/non-zero vectors, latency) and verifies every `semantic_documents` row was embedded by the same provider name/model before trusting searches;
- evaluates English and Chinese keyword and semantic search relevance (recall@5, MRR@5) against `apps/api/src/fixtures/ai-golden.json`;
- when Matrix-Agent gateway and `AI_MODEL` are configured, asks the grounded assistant each golden question and reports retrieval hit rate, citation reliability (answers must include valid in-range `[n]` markers for provided records), answer accuracy (expected record cited and required facts mentioned), no-record honesty (out-of-domain questions return the deterministic no-record answer without claiming a source), plus token usage and estimated USD cost from the configured prices;
- in `--strict` mode exits non-zero if the embedding provider is not production-ready, the semantic index is out of sync, golden records are unpublished, any search/assistant metric is below the fixture thresholds, live assistant evaluation was skipped, or pricing/rate-limit/output-cap configuration is invalid.

Update `apps/api/src/fixtures/ai-golden.json` when the published catalog or expected answer facts change. The assistant also rejects completions whose citation markers are missing or reference records outside the retrieved context (`503 AI_CITATIONS_INVALID`), and emits structured `assistant_token_usage` JSON logs (`model`, `inputTokens`, `outputTokens`, `estimatedCostUsd`, `citationValid`) for operational monitoring.

## Catalog data quality and scale audit

Use the live audit to confirm actual catalog scale and integrity rather than assuming imported fixtures represent production content:

```sh
bun run data:audit            # human-readable report
bun run data:audit -- --json  # machine-readable CatalogQualityReport JSON
bun run data:audit -- --strict # exits non-zero on index drift or empty catalog
```

The report is also available from `GET /api/v1/catalog/quality`. It queries PostgreSQL (and Meilisearch/semantic documents when configured) and reports:

- **Published scale**: published GPU, AI model, model variant, benchmark, benchmark result, technology, article and market observation counts.
- **Field completeness**: per-entity required/optional field coverage; for GPUs this breaks out bus width, bandwidth, base/boost clocks, board power and shader cores, and for model variants parameters, precision and context window. Entities with no published records show `0%` coverage, never an invented value.
- **Provenance and source coverage**: published field values backed by active verified revision heads, records with full field provenance, active verified revision count, and source counts by kind (`official`, `independent`, `aggregator`, `community`) plus sources referenced by active heads.
- **Freshness**: latest published record update per entity/table, latest verified revision timestamp, and latest source retrieval timestamp.
- **Derived index consistency**: Meilisearch document count, missing/extra/content-mismatch IDs compared with freshly built published search documents; semantic pgvector document set and embedding model name compared with the configured embedding provider (`bun run semantic:reindex` / `bun run search:reindex` fix drift).

Run `bun run data:audit -- --strict` after imports, restores, deployments and periodically in production monitoring. Strict mode fails when Meilisearch or semantic pgvector is out of sync with published PostgreSQL records or when no GPU/model/benchmark records are published.
