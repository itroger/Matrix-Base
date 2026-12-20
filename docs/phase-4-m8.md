# Phase 4 · M8: Full-Text Search, Derived Index Sync and Valkey Catalog Cache

M8 connects the Meilisearch and Valkey services already declared in local infrastructure to the MatrixBase API and Web app. The search index is strictly derived from published catalog records and can always be rebuilt from PostgreSQL; pending or rejected revisions are never indexed.

## Implemented capabilities

1. **Shared search contracts & OpenAPI** ([packages/schemas/src/api.ts](../packages/schemas/src/api.ts), [packages/schemas/src/openapi.ts](../packages/schemas/src/openapi.ts))
   - `SearchQuery` validates a trimmed 1–200 character term, optional `type` filter (`hardware`, `aiModel`, `benchmark`), and coerced pagination (`limit` 1–50, `offset` 0–1000).
   - `SearchHit` and `SearchResponse` define strict published-record metadata (`type`, `recordId`, `slug`, `title`, `subtitle`, `summary`, `href`, `total`, `processingTimeMs`).
   - `GET /api/v1/search` is registered in the OpenAPI 3.1 document and Scalar reference.

2. **Derived Meilisearch indexer and incremental publish sync** ([apps/api/src/services/search-service.ts](../apps/api/src/services/search-service.ts), [apps/api/src/reindex-search.ts](../apps/api/src/reindex-search.ts))
   - `buildSearchDocuments` derives searchable documents from the published GPU, AI model and benchmark catalog views only. Subtitle, summary and keywords reflect published specifications, variants, developers, precision, scope, metrics, and associated hardware/model names.
   - `createMeilisearchClient` is a dependency-free REST client that configures `searchableAttributes` and filterable `type`, waits for Meilisearch task completion, and maps unavailability to `503 SEARCH_UNAVAILABLE` or `503 SEARCH_INDEX_NOT_READY` errors.
   - `bun run search:reindex` rebuilds the index from authoritative PostgreSQL tables (create index, patch settings, delete all documents, upsert in batches). `MEILI_INDEX` overrides the default `matrixbase_catalog` UID.
   - Publication triggers `syncPublishedRecord`: GPU/`gpuSpecs` updates upsert or delete the affected hardware document, model/variant and benchmark/result publications refresh their parent documents, and manufacturer/architecture publications refresh embedded GPU documents. Hook failures are logged and never block publication.

3. **Valkey catalog read cache** ([apps/api/src/services/cache-service.ts](../apps/api/src/services/cache-service.ts))
   - `createCachedCatalogService` wraps catalog list/detail reads with a 60-second TTL in Valkey using `Bun.RedisClient` and validates cached payloads against shared Zod schemas.
   - Cache keys are generation-scoped; every atomic publication increments the namespace generation so stale catalog reads are invalidated immediately.
   - Cache connection failures, malformed entries, and network errors fail open: catalog reads continue from PostgreSQL and writes are best-effort.

4. **Web search experience** ([apps/web/app/search/page.tsx](../apps/web/app/search/page.tsx), [apps/web/components/search-workbench.tsx](../apps/web/components/search-workbench.tsx), [apps/web/app/page.tsx](../apps/web/app/page.tsx))
   - `/search` server-renders initial results from `fetchSearch` and hydrates a nuqs-synced workbench (`?q=...&type=...`) that queries the same-origin API proxy.
   - Type filter tabs isolate hardware, AI models, and benchmarks; loading, honest empty, and index-not-ready/unavailable states are surfaced explicitly.
   - The homepage adds a global search form and navigation link to `/search`.

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run build
bun run search:reindex
bun run search:verify
```

`bun run search:reindex` rebuilds the Meilisearch index from published PostgreSQL records. `bun run search:verify` runs [apps/api/src/verify-m8.ts](../apps/api/src/verify-m8.ts) against the migrated PostgreSQL database, Meilisearch, and (when `VALKEY_URL` is set) Valkey: it publishes a synthetic fixture through the review workflow, checks full rebuild searchability and type filters, verifies incremental index updates on superseding publication, confirms Valkey cache population and generation invalidation, then removes all synthetic rows and restores the derived index.
