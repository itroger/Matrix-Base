# Search

Matrix-Base provides keyword search, semantic search, and grounded RAG retrieval.

## Keyword search

- Engine: Meilisearch (`MEILI_URL`, `MEILI_MASTER_KEY`, optional `MEILI_INDEX`).
- Source: `buildSearchDocuments` in `apps/api/src/services/search-service.ts` derives
  searchable documents from published records:
  - `hardware` — GPUs/motherboards: title, manufacturer/architecture or
    series/chipset subtitle, memory/bandwidth/power or platform/spec summary, keywords;
  - `aiModel` — model title/developer and variant metadata;
  - `technology` — name, category, summary;
  - `marketObservation` — title, topic, summary, body.
- Index rebuild: `bun run search:reindex` (or the `search-reindex` pg-boss queue).
- Publication sync: `SearchIndexer.syncPublishedRecord` updates the affected document
  or removes it when unpublished.
- API: `GET /api/v1/search?q=&type=&limit=&offset=`, response validated by
  `SearchResponse`.

`SearchType` is limited to `hardware`, `aiModel`, `technology`, and
`marketObservation`.

## Semantic search

- Storage: PostgreSQL `semantic_documents` with `vector(768)` and HNSW cosine index.
- Embedding provider: configured by `EMBEDDING_PROVIDER`:
  - `local` (default) — deterministic offline hashing provider for development, CI, and
    tests; marked `productionReady=false`;
  - `matrix-agent` — embeddings routed through Matrix-Agent
    `POST /v1/embeddings` with `AI_EMBEDDING_MODEL` in `provider:model` form.
- Reindex: `bun run semantic:reindex` or the `semantic-reindex` pg-boss queue. The
  service batches documents, validates dimensions and finiteness, and stores content
  hashes and embedding model names. A model change requires reindexing.
- API: `GET /api/v1/search/semantic?q=&type=&limit=&offset=`, response validated by
  `SemanticSearchResponse` with cosine `similarity`.
- Fallback: when the configured embedding provider supplies a similarity cutoff,
  `withSemanticFallback` supplements empty keyword results with validated semantic
  matches. If Matrix-Agent is unreachable the semantic error is mapped to
  `503 SEMANTIC_UNAVAILABLE` and keyword search remains available.

## Assistant retrieval

The assistant uses the retrieval stack (`SearchService` optionally wrapped by semantic
fallback). It trims multi-turn history, retrieves candidate sources, builds a grounded
prompt containing only verified published records, and validates `[n]` citations before
returning or completing an answer. Citation validation is fail-closed: out-of-range or
missing citations produce `AI_CITATIONS_INVALID` and no answer is published.

## Verification

- `bun run verify search` — Meilisearch index sync, cache integration, publication sync.
- `bun run verify semantic` — pgvector indexing, semantic search, assistant citation
  validation, fail-closed behavior, and provider mismatch protection.
- `bun run verify data -- --strict` — verifies Meilisearch and pgvector indexes are in
  sync with published records and the configured embedding provider.
- `bun run ai:evaluate` — evaluates bilingual keyword/semantic recall and live assistant
  accuracy against `apps/api/src/fixtures/ai-golden.json`.
