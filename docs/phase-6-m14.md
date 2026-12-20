# Phase 6 · M14: Production Reliability — Distributed Rate Limiting, Dependency Status and Graceful Lifecycle

M14 hardens the API for multi-instance container deployments: rate-limit quotas are shared through Valkey with resilient local fallback, operators get an honest dependency status endpoint, and requests and shutdowns are bounded by explicit timeouts and draining.

## Implemented capabilities

1. **Valkey-backed distributed rate limiting** ([apps/api/src/rate-limit.ts](../apps/api/src/rate-limit.ts))
   - `createValkeyRateLimitStore` implements the fixed-window counter with atomic `INCR` on window-scoped keys (`matrixbase:ratelimit:v1:<scope>:<client>:<windowStart>`) and a TTL bounded to the window; a `ping()` probe and composable `RateLimitStore` interface make it unit-testable.
   - `createDistributedRateLimiter` shares quotas across all API instances; if Valkey is unreachable it logs one warning, enters a short cooldown and falls back to a local in-memory limiter so availability is preserved without dropping all protection.
   - Storage selection: `RATE_LIMIT_STORE=valkey` (default when `VALKEY_URL` is set) or `memory`. Invalid configuration fails closed at startup.
   - `createApp` now supports async limiters via `rateLimit.createLimiter`, scoped per limiter kind (`global`, `auth`, `write`, `assistant`); `RateLimiter.check` accepts sync or async results while keeping the synchronous in-memory limiter API.

2. **Dependency-aware status endpoint** ([apps/api/src/services/health-service.ts](../apps/api/src/services/health-service.ts))
   - Added `GET /api/v1/status` (schemas `SystemStatusResponse`, `SystemDependencyStatus`) returning `{ status: "ok" | "degraded" | "unavailable", checkedAt, dependencies }` with each dependency's `name`, `required`, `status` and measured `latencyMs`.
   - Probes run in parallel with a per-probe timeout (`STATUS_PROBE_TIMEOUT_MS`, default `2000`); exceptions never leak driver details. `postgresql` is required; `meilisearch` and `valkey` are optional and degrade status without making the process unready.
   - `MeilisearchClient.health()` checks `/health`; the Valkey cache/rate-limit stores expose `ping()`.
   - `/ready` remains the load-balancer database+pgvector readiness probe and now also returns `503` during shutdown draining.

3. **Request timeouts and graceful shutdown** ([apps/api/src/lifecycle.ts](../apps/api/src/lifecycle.ts), [apps/api/src/index.ts](../apps/api/src/index.ts))
   - Middleware bounds API requests (excluding `/health` and `/ready`) with `REQUEST_TIMEOUT_MS` (default `30000`, `0` disables) and returns structured `504 REQUEST_TIMEOUT` (logged and traced with the error code).
   - `createGracefulShutdown` handles `SIGTERM`/`SIGINT` idempotently: flips readiness to `503` first, calls `server.stop(false)` to stop accepting new connections and drain in-flight requests, force-closes remaining connections after `SHUTDOWN_TIMEOUT_MS` (default `10000`), then closes telemetry, rate-limit store, cache client and database with per-resource error isolation before exiting.

4. **Contract, tests and verification**
   - OpenAPI 3.1 document and generated Orval client include `GET /api/v1/status` (`bun run api:generate` / `bun run api:check`).
   - Unit tests cover distributed limiter sharing/window rollover/fallback/cooldown/recovery, status derivation/timeouts/error masking, lifespan drain/force-close/idempotency/closer failure isolation, async limiter injection and request timeout behavior.
   - New `bun run status:verify` (`apps/api/src/verify-m14.ts`) runs against real PostgreSQL, Meilisearch and Valkey: verifies live `/api/v1/status` probes, degraded derivation, and shared quota enforcement across two independent API instances with `429 RATE_LIMITED` and rate-limit headers.

## Verification

```sh
bun run api:generate
bun run api:check
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run build
bun run size:check
bun run status:verify
bunx playwright test
```

All checks pass locally; `status:verify` requires `DATABASE_URL`, `VALKEY_URL` and optionally `MEILI_URL`/`MEILI_MASTER_KEY`.
