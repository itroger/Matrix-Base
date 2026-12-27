# Backend

`apps/api` is a Bun application exposing a Hono REST API, a pg-boss worker, and CLI
verification/import scripts.

## Entry points

- `src/index.ts` — builds dependencies, starts `Bun.serve`, configures graceful shutdown
  and telemetry.
- `src/app.ts` — `createApp(probe, options)` wires middleware, routes, validation, error
  mapping, rate limiting, timeouts, and request logging/OTel spans.
- `src/worker.ts` — starts pg-boss runtime, schedules, and production job handlers.
- `src/jobs.ts` — search/semantic reindex handlers and TypeScript ingestion submission.
- `src/observability.ts` — structured JSON logging, request ID propagation, OTel.
- `src/lifecycle.ts` — readiness draining and resource shutdown.
- `src/rate-limit.ts` — in-memory and Valkey fixed-window rate limiters.
- `src/auth.ts` — bearer token actor resolver and role checks.
- `src/better-auth.ts` — Better Auth configuration and session actor resolver.

## Services

- `CatalogService` — composition root in `services/catalog-service.ts` over focused
  modules in `services/catalog/`: `revisions.ts` (submit/review/list), `publisher.ts`
  (atomic publication), `hardware.ts` (GPU/CPU/motherboard/device reads),
  `models.ts`, `benchmarks.ts`, `content.ts`, and `shared.ts` (provenance helpers and
  transaction mapper).
- `CachedCatalogService` — read-through cache with generation-based invalidation and
  post-publish hooks.
- `SearchService` — optional Meilisearch indexing/keyword search with PostgreSQL-backed
  catalog search fallback when Meilisearch is not configured or unavailable.
- `SemanticService` — pgvector indexing, semantic search, and keyword-to-semantic
  fallback.
- `EmbeddingService` — local deterministic hashing provider (offline/development) and
  Matrix-Agent embedding provider.
- `AssistantService` — RAG retrieval, grounded prompting, citation validation, SSE
  streaming, usage/cost tracking; prompt/citation helpers live in
  `services/assistant-prompt.ts`.
- `MatrixAgentClient` — native fetch client for Matrix-Agent split into
  `matrix-agent-client.ts` (client/transport/streaming), `matrix-agent-protocol.ts`
  (Zod schemas/types), and `matrix-agent-errors.ts` (error codes/mapping).
- Shared SSE framing/UTF-8 decoding lives in `@matrix-base/schemas/sse`
  (`SseParser`, `SseStreamDecoder`) and is reused by both the API gateway client and the
  Web assistant client; business event validation remains in each client.
- `CatalogQualityService` — completeness, provenance, freshness, index consistency.
- `HealthService` — dependency status probing.
- `JobQueueService` — pg-boss job runtime, run logging, and retry/DLQ behavior.

## API routes

| Method   | Path                                                  | Auth                     | Purpose                       |
| -------- | ----------------------------------------------------- | ------------------------ | ----------------------------- |
| GET      | `/health`                                             | none                     | Liveness                      |
| GET      | `/ready`                                              | none                     | Database + pgvector readiness |
| GET      | `/api/v1`                                             | none                     | API version metadata          |
| GET      | `/api/v1/openapi.json`                                | none                     | OpenAPI 3.1 document          |
| GET      | `/api/v1/docs`                                        | none                     | Scalar API reference          |
| GET      | `/api/v1/status`                                      | none                     | Dependency health snapshot    |
| GET      | `/api/v1/auth/me`                                     | optional                 | Current actor                 |
| GET/POST | `/api/auth/*`                                         | none                     | Better Auth handler           |
| GET      | `/api/v1/revisions`                                   | reviewer/admin           | List/filter revisions         |
| POST     | `/api/v1/revisions`                                   | submitter/reviewer/admin | Submit pending revision       |
| GET      | `/api/v1/revisions/:id`                               | submitter/reviewer/admin | Read one revision             |
| POST     | `/api/v1/revisions/:id/review`                        | reviewer/admin           | Verify or reject              |
| POST     | `/api/v1/publish`                                     | reviewer/admin           | Atomic record publication     |
| GET      | `/api/v1/jobs/runs`                                   | admin                    | Job run history               |
| GET      | `/api/v1/catalog/quality`                             | none                     | Quality report                |
| GET      | `/api/v1/catalog/gpus`, `/gpus/:slug`                 | none                     | GPU catalog                   |
| GET      | `/api/v1/catalog/cpus`                                | none                     | CPU catalog                   |
| GET      | `/api/v1/catalog/motherboards`, `/motherboards/:slug` | none                     | Motherboard catalog           |
| GET      | `/api/v1/catalog/models`, `/models/:slug`             | none                     | AI model catalog              |
| GET      | `/api/v1/catalog/benchmarks`, `/benchmarks/:slug`     | none                     | Benchmark catalog             |
| GET      | `/api/v1/catalog/technologies`, `/technologies/:slug` | none                     | Technologies                  |
| GET      | `/api/v1/catalog/market-observations`, `/:slug`       | none                     | Market observations           |
| GET      | `/api/v1/search`                                      | none                     | Keyword search                |
| GET      | `/api/v1/search/semantic`                             | none                     | Semantic search               |
| POST     | `/api/v1/assistant`                                   | none                     | Grounded assistant answer     |
| POST     | `/api/v1/assistant/stream`                            | none                     | Grounded assistant SSE stream |

## Middleware and cross-cutting behavior

- Request IDs: accepts safe `x-request-id` or generates a UUID; returns it on responses.
- Security headers: `x-content-type-options`, `x-frame-options`, `referrer-policy`,
  `permissions-policy`, `cross-origin-resource-policy`.
- Rate limiting: global, auth, write, and assistant scopes; memory or Valkey store;
  returns `429 RATE_LIMITED` with `Retry-After` and `X-RateLimit-*` headers. Client IPs
  come from the direct socket by default; set `TRUST_PROXY_HEADERS=true` only behind a
  trusted proxy that overwrites `X-Real-IP` / `X-Forwarded-For`.
- Timeouts: configurable request timeout (`504 REQUEST_TIMEOUT`); assistant streams
  manage their own timeout and 15-second keepalive.
- Errors: `ServiceError` maps to `{ error: { code, message, details? } }`; unexpected
  errors return `500 INTERNAL_ERROR`; unknown routes return `404 NOT_FOUND`.
- Graceful shutdown: `/ready` returns `503` while draining, then closes resources.

## Configuration

All runtime configuration comes from environment variables documented in
`docs/operations/configuration.md`. `config.ts` rejects template placeholders and weak
production secrets when `NODE_ENV=production`. There is no provider API key stored or
read by this application; AI traffic is authenticated to Matrix-Agent with
`MATRIX_AGENT_TOKEN`. Verification scripts run through `scripts/verify.ts`
(`bun run verify <target>`).
