# Monitoring

## Health and readiness

- `GET /health` — process liveness; does not depend on the database.
- `GET /ready` — PostgreSQL with pgvector readiness; returns `503` during startup
  failure or graceful shutdown draining.
- `GET /api/v1/status` — dependency snapshot (`postgresql` required; configured
  `meilisearch`, `valkey`, and `matrix-agent` optional) with per-dependency status and
  latency. Unconfigured optional services are omitted rather than reported as failures.
  Overall status is `ok`, `degraded` (configured optional dependency unavailable), or
  `unavailable` (required dependency unavailable). Probe errors are masked.

## Structured logs

API requests emit JSON logs through `createRequestLogger()` with:

- `requestId`, `method`, `path`, `status`, `durationMs`, `traceId`, optional `errorCode`.

`x-request-id` is returned on every API response; clients may supply a safe ID matching
`[a-zA-Z0-9._-]{8,128}`. The Web proxy propagates request IDs and W3C trace headers and
logs its own server errors as JSON (`matrix-base-web`).

Assistant usage logs include model, request ID, token usage, estimated cost, citation
validation, and latency metrics (`assistant_token_usage`, `assistant_stream_metrics`).
Rate-limit store failures emit a single warning per cooldown and fall back to in-memory
limits.

## Tracing

OpenTelemetry is enabled when `OTEL_ENABLED=true` or
`OTEL_EXPORTER_OTLP_ENDPOINT` is set. The API creates spans named
`METHOD /path` with HTTP status, request ID, and error attributes. The worker starts
telemetry as `matrix-base-worker`; the API defaults to `matrix-base-api`
(`OTEL_SERVICE_NAME` overrides).

## Rate limiting and timeouts

- Fixed-window limits: global, auth, write, and assistant scopes.
- Responses include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`;
  rejections return `429 RATE_LIMITED` with `Retry-After`.
- Without `VALKEY_URL`, limits use the in-process memory store. When Valkey is
  configured, distributed counting uses key TTLs and local fallback activates for a
  short cooldown if Valkey is unreachable.
- General API requests timeout with `504 REQUEST_TIMEOUT`.
- Assistant streams have per-stream timeouts, heartbeats, and cancellation metrics.

## Background jobs

`bun run jobs:runs` and `GET /api/v1/jobs/runs` (admin) expose pg-boss execution history
from `job_runs`, including queue, status, attempt, payload, result/error, and timestamps.
The worker logs startup status and schedule configuration.

## Data and index health

`GET /api/v1/catalog/quality` and `bun run data:audit` report:

- published record counts and field completeness;
- verified provenance coverage, active revision heads, sources, and freshness;
- Meilisearch index sync (missing/extra/content mismatches);
- pgvector semantic index sync and embedding model match.

`--strict` fails when derived indexes drift or required published data is empty.

## Verification commands

```sh
bun run verify observability
bun run verify status
bun run verify data -- --strict
```
