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

`packages`:

- `packages/database/src/schema.test.ts`
- `packages/schemas/src/domain.test.ts`, `api.test.ts`, `index.test.ts`
- `packages/ingestion` (`bun run ingestion:test`) — manifest parsing, schema
  validation, unit conversion, large-integer precision, provenance snapshots,
  deterministic UUIDs, GPU/model/benchmark revision building, submission idempotency,
  dry run, and unified error handling

Self-contained runtime checks:

```sh
bun run stream:verify
```

### Database, integration, and E2E

These require running local services (Docker Compose) and a migrated database:

```sh
bun run db:migrate
bun run db:verify
bun run api:verify
bun run auth:verify
bun run search:reindex
bun run search:verify
bun run content:verify
bun run jobs:verify
bun run observability:verify
bun run semantic:verify
bun run status:verify
bun run ai:evaluate
bun run data:audit -- --strict
bun run gateway:verify -- --cross-repo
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
reusing the configured database/indexes. `e2e/resilience.spec.ts` exercises live status,
keyword/semantic search, mocked SSE assistant streaming, fail-closed outages, and
mid-generation Stop.

## Standards

- Never mark an unexecuted environment-dependent check as passed.
- Tests must not leave persistent fixture rows; integration scripts clean up in
  `finally`.
- Use `rateLimit: { enabled: false }` in in-process integration apps to avoid local
  rate-limit interference.
- Use deterministic UUIDs in manifests and fixtures when idempotency matters.
