# Testing

Testing is organized around current product behavior: API contracts, review/publication
workflow, database constraints, catalog/search/semantic flows, AI boundary and
assistant behavior, ingestion normalization, UI components, and E2E flows.

## Test suites

### Unit and component tests (`bun run test`)

`apps/api`:

- `app.test.ts` — routes, validation, RBAC, errors, rate limiting, status, assistant
- `ingestion-flow.test.ts` — ingestion submission, review, and publication flow
- `lifecycle.test.ts` — readiness drain and shutdown
- `rate-limit.test.ts` — fixed-window and distributed limiter behavior
- `services/ai-boundary.test.ts` — forbids AI provider SDKs and legacy provider env reads
- `services/ai-config.test.ts` — cost, output cap, and rate-limit runtime config
- `services/ai-evaluation.test.ts` — golden dataset metrics and strict gates
- `services/assistant-service.test.ts` — retrieval, citations, history, streaming
- `services/cache-service.test.ts` — cache read-through, generation invalidation
- `services/embedding-service.test.ts` — local and Matrix-Agent embedding providers
- `services/health-service.test.ts` — dependency probes and status
- `services/matrix-agent-client.test.ts` — client protocol, errors, retries, SSE
- `services/matrix-agent-contract.test.ts` — self-contained gateway contract
- `services/search-service.test.ts` — search documents and index sync
- `services/semantic-service.test.ts` — pgvector reindex/search/fallback

`apps/web`:

- `components/assistant-panel.test.tsx`
- `components/assistant-drawer.test.tsx`
- `components/assistant-markdown.test.tsx`
- `lib/assistant-stream.test.ts`
- `lib/proxy.test.ts`
- `lib/api.test.ts`
- `lib/governance.test.ts` — forbids reintroducing static catalog databases or virtual
  seed IDs in the Web app

`packages`:

- `packages/database/src/schema.test.ts`
- `packages/schemas/src/domain.test.ts`, `api.test.ts`, `index.test.ts`, `sse.test.ts`
  (CRLF/CR/LF, split UTF-8, multi-line data, comments, empty events, buffer limits,
  trailing frames)
- `packages/ingestion` (`bun run ingestion:test`) — manifest parsing, schema
  validation, unit conversion, large-integer precision, provenance snapshots,
  deterministic UUIDs, GPU/motherboard/model/benchmark revision building, manifest
  determinism/duplicate detection, submission idempotency, dry run, and unified error
  handling

Self-contained runtime checks:

```sh
bun run verify stream
```

### Database, integration, and E2E

These require PostgreSQL and a migrated database; search/content/jobs verification
requires Meilisearch, and live AI evaluation/gateway checks require Matrix-Agent and
configured models. `bun run verify all` skips Meilisearch-dependent targets with a
clear message when `MEILI_URL` is unset. Valkey is optional for status checks:

```sh
bun run db:migrate
bun run verify db
bun run verify api
bun run verify auth
bun run catalog:import
bun run search:reindex
bun run semantic:reindex
bun run verify search
bun run verify content
bun run verify jobs
bun run verify observability
bun run verify semantic
bun run verify status
bun run ai:evaluate
bun run verify data -- --strict
bun run verify gateway -- --cross-repo
bun run e2e
```

Live AI checks require a running Matrix-Agent gateway and configured `AI_MODEL` /
embedding model. If the external environment is not available, record them as not
executed rather than passed. `ai:evaluate -- --strict` enforces production readiness
(Matrix-Agent embeddings, gateway health, model capabilities, pricing, and thresholds).

E2E prerequisites:

```sh
bunx playwright install chromium
bun run build
bun run e2e
```

Playwright starts the API on a dedicated port and the built Web app on port 3100,
reusing the configured database/indexes. `e2e/catalog.spec.ts` covers model topics,
ASUS motherboards, theme/locale, and mobile layout; `e2e/resilience.spec.ts` exercises
live status, keyword/semantic search (including motherboards), mocked SSE assistant
streaming, fail-closed outages, and mid-generation Stop.

## Standards

- Never mark an unexecuted environment-dependent check as passed.
- Tests must not leave persistent fixture rows; integration scripts clean up in
  `finally`.
- Use `rateLimit: { enabled: false }` in in-process integration apps to avoid local
  rate-limit interference.
- Use deterministic UUIDs in manifests and fixtures when idempotency matters.
