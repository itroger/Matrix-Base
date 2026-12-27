# Configuration

Configuration is supplied through environment variables. `.env.example` contains local
development defaults; `.env.production.example` is a production template with
placeholders. Never commit populated `.env` files.

## Core runtime

| Variable             | Default                 | Purpose                                                                                                   |
| -------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `API_HOST`           | `127.0.0.1`             | API bind address (containers use `0.0.0.0`)                                                               |
| `API_PORT`           | `3080`                  | API listen port                                                                                           |
| `API_BASE_URL`       | `http://127.0.0.1:3080` | API origin for Web, worker, and scripts                                                                   |
| `POSTGRES_HOST_PORT` | `5432`                  | Local Compose PostgreSQL host port                                                                        |
| `DATABASE_URL`       | local compose URL       | PostgreSQL connection string                                                                              |
| `VALKEY_URL`         | unset (optional)        | Valkey URL for shared cache/distributed rate limits; unset uses local memory limits and no external cache |
| `MEILI_URL`          | unset (optional)        | Meilisearch URL; unset uses PostgreSQL-backed catalog search                                              |
| `MEILI_MASTER_KEY`   | unset                   | Meilisearch API key, required when `MEILI_URL` is set                                                     |
| `MEILI_INDEX`        | `matrix-base_catalog`   | Meilisearch index UID                                                                                     |

## Authentication and authorization

| Variable                      | Purpose                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`          | Session signing secret, minimum 32 characters; auth fails closed when unset/short                             |
| `BETTER_AUTH_URL`             | Public API/auth base URL                                                                                      |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Comma-separated additional trusted origins                                                                    |
| `REVIEWER_TOKENS`             | Optional JSON map of bearer token (>=16 chars) to `{ actorId, role }`; write endpoints fail closed when unset |

## Rate limits and timeouts

| Variable                   | Default                                     | Purpose                                                                                 |
| -------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------- |
| `TRUST_PROXY_HEADERS`      | `false`                                     | Trust proxy-supplied client IP headers; enable only behind a proxy that overwrites them |
| `RATE_LIMIT_MAX_REQUESTS`  | `600`                                       | Global requests per minute                                                              |
| `RATE_LIMIT_AUTH_MAX`      | `30`                                        | `/api/auth/*` per minute                                                                |
| `RATE_LIMIT_WRITE_MAX`     | `120`                                       | Non-GET/HEAD requests per minute                                                        |
| `RATE_LIMIT_ASSISTANT_MAX` | `20`                                        | Assistant endpoints per minute                                                          |
| `RATE_LIMIT_STORE`         | `valkey` if `VALKEY_URL` set, else `memory` | `memory` (per instance, default) or `valkey` (shared across instances)                  |
| `REQUEST_TIMEOUT_MS`       | `30000`                                     | General request timeout (`0` disables)                                                  |
| `SHUTDOWN_TIMEOUT_MS`      | `10000`                                     | Graceful shutdown drain timeout                                                         |
| `STATUS_PROBE_TIMEOUT_MS`  | `2000`                                      | Per-dependency status probe timeout                                                     |

## Matrix-Agent and AI

| Variable                       | Purpose                                                       |
| ------------------------------ | ------------------------------------------------------------- |
| `MATRIX_AGENT_URL`             | Gateway origin without `/v1`                                  |
| `MATRIX_AGENT_TOKEN`           | Gateway bearer token                                          |
| `AI_MODEL`                     | Chat model in `provider:model` format                         |
| `AI_ASSISTANT_TIMEOUT_MS`      | Assistant timeout override (ms, default 180000 for stream)    |
| `AI_MAX_OUTPUT_TOKENS`         | Maximum completion tokens (default 400)                       |
| `AI_INPUT_COST_PER_1M_TOKENS`  | Input token price for cost reporting                          |
| `AI_OUTPUT_COST_PER_1M_TOKENS` | Output token price for cost reporting                         |
| `EMBEDDING_PROVIDER`           | `local` (offline deterministic, default) or `matrix-agent`    |
| `AI_EMBEDDING_MODEL`           | Embedding model in `provider:model` format for `matrix-agent` |

No model-provider API keys are read by Matrix-Base; credentials belong to Matrix-Agent.

## Worker and jobs

| Variable                       | Default         | Purpose                                                |
| ------------------------------ | --------------- | ------------------------------------------------------ |
| `PG_BOSS_SCHEMA`               | pg-boss default | PostgreSQL schema for queue tables                     |
| `JOB_POLLING_INTERVAL_SECONDS` | `2`             | Worker polling interval                                |
| `JOBS_SEARCH_REINDEX_CRON`     | `0 */6 * * *`   | Search reindex schedule (`off` disables)               |
| `JOBS_SEMANTIC_REINDEX_CRON`   | `15 */6 * * *`  | Semantic reindex schedule                              |
| `JOBS_INGESTION_CRON`          | unset           | Ingestion schedule (disabled unless set and not `off`) |
| `INGESTION_TOKEN`              | unset           | Bearer token used by ingestion jobs and import scripts |

## Telemetry

| Variable                             | Purpose                                             |
| ------------------------------------ | --------------------------------------------------- |
| `OTEL_ENABLED`                       | Set `true` to enable tracing                        |
| `OTEL_EXPORTER_OTLP_ENDPOINT`        | Base OTLP endpoint; setting it also enables tracing |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | Optional trace-specific endpoint                    |
| `OTEL_SERVICE_NAME`                  | Override default service name                       |

## Local tooling

| Variable   | Purpose                                   |
| ---------- | ----------------------------------------- |
| `WEB_PORT` | Managed local Web port (default `3000`)   |
| `NO_PROXY` | Local loopback bypass for scripts/proxies |

## Validation and rollout rules

- With `NODE_ENV=production`, API and worker startup fails fast if `DATABASE_URL`,
  `BETTER_AUTH_SECRET` (<32 chars), `BETTER_AUTH_URL`, or configured dependency tokens
  are missing or still contain template placeholders (`CHANGE_ME`,
  `matrix-base-local-development`, `replace-with-service-token`).
- Secrets must be supplied by the deployment secret manager.
- Token pricing must be configured before using `ai:evaluate -- --strict`.
- Changing `EMBEDDING_PROVIDER` or `AI_EMBEDDING_MODEL` requires `semantic:reindex` and
  restarting API/worker processes.
- Restart API and worker after changing AI or job configuration.
- `RATE_LIMIT_STORE=valkey` requires `VALKEY_URL`.
- Meilisearch and Valkey are optional: leaving `MEILI_URL`/`VALKEY_URL` unset keeps
  catalog development and single-instance deployments functional without those
  services. Setting a service URL enables its dedicated health probe and status entry.
