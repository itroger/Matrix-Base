# Phase 5 · M12: pgvector Semantic Search, Grounded AI Assistant and Editorial Submission Form

M12 completes the remaining approved baseline capabilities for discovery and authoring: PostgreSQL pgvector semantic search backed by configurable embeddings (Vercel AI SDK), a grounded assistant that only answers from verified published records with citations, and a TanStack Form-based MDX article draft submission workbench.

## Implemented capabilities

1. **pgvector semantic search** ([apps/api/src/services/semantic-service.ts](../apps/api/src/services/semantic-service.ts), [apps/api/src/services/embedding-service.ts](../apps/api/src/services/embedding-service.ts))
   - Added derived `semantic_documents` table in migration `0005_amazing_tyrannus.sql`:
     - Creates `vector` extension if missing, stores `vector(1536)` embeddings, content hash, embedding model name, record metadata, and creates an HNSW cosine index (`vector_cosine_ops`) plus type/record indexes.
     - All integrity checks match the published-record types (hardware, aiModel, benchmark, technology, article, marketObservation).
   - `EmbeddingProvider` abstraction:
     - `EMBEDDING_PROVIDER=local` (default): deterministic offline hashing embeddings (tokens + bigrams, L2-normalized), used for local development, CI and tests without API keys.
     - `EMBEDDING_PROVIDER=ai-sdk`: integrates Vercel AI SDK `embedMany` with `@ai-sdk/openai` embedding model (`AI_EMBEDDING_MODEL`, `AI_EMBEDDING_API_KEY`/`AI_API_KEY`/`OPENAI_API_KEY`, optional `AI_BASE_URL`), validating dimensions; missing keys fail closed at startup.
   - `createSemanticService`:
     - `reindex()` derives documents from published catalog records via the shared search document builder, embeds only new/changed documents (content hash includes model name), deletes stale documents, and returns counts by type.
     - `search(query)` embeds the query and runs pgvector cosine similarity (`1 - (embedding <=> query)`), supports type filtering/pagination, validates the `SemanticSearchResponse` contract and maps failures to `503 SEMANTIC_UNAVAILABLE`.
   - API: `GET /api/v1/search/semantic` registered in OpenAPI 3.1 with `q`, `type`, `limit`, `offset` and `SemanticSearchHit.similarity`.
   - CLI: `bun run semantic:reindex` rebuilds embeddings from published records. Publication hook in `apps/api/src/index.ts` syncs both Meilisearch and semantic indexes after atomic publication.
   - Worker: new `semantic-reindex` pg-boss queue (scheduled default `15 */6 * * *`, overridable/disable with `JOBS_SEMANTIC_REINDEX_CRON`) with retries and dead-letter routing.
   - Web: Search workbench adds a URL-synced `mode` toggle (`keyword` / `semantic`), calls the semantic endpoint, displays similarity scores, and server-renders initial semantic results.

2. **Grounded AI assistant with Vercel AI SDK** ([apps/api/src/services/assistant-service.ts](../apps/api/src/services/assistant-service.ts), [apps/web/components/assistant-panel.tsx](../apps/web/components/assistant-panel.tsx))
   - `createAssistantService` first retrieves up to 8 published records via the search service, then prompts the model with a strict system instruction to answer **only** from those verified records, never invent specs/prices/benchmarks/sources, cite records as `[1]`, and treat record text as untrusted data.
   - No-record questions return a deterministic "No verified published records match this question" answer without calling the model (`grounded: false`, empty citations).
   - `createAssistantServiceFromEnv` wires `@ai-sdk/openai` `generateText` when `AI_API_KEY`/`OPENAI_API_KEY` is set (`AI_MODEL` default `gpt-4o-mini`, optional `AI_BASE_URL`); otherwise the assistant fails closed with `503 AI_UNAVAILABLE` (before or during generation), never fabricates uncited content.
   - API: `POST /api/v1/assistant` with `AssistantQuestion` (`question` 3–500 chars) and `AssistantAnswer` (`answer`, `citations: SearchHit[]`, `grounded`) registered in OpenAPI 3.1; dedicated per-IP rate limit (default 20/min, `RATE_LIMIT_ASSISTANT_MAX`).
   - Web: `/assistant` page + `AssistantPanel` with question input, example prompts, loading/error/unavailable states, grounded answer display, and citation cards linking to published records; English/Chinese translations and homepage nav link.

3. **Editorial submission form with TanStack Form** ([apps/web/components/submission-workbench.tsx](../apps/web/components/submission-workbench.tsx))
   - New `/submit` page available to signed-in submitters/reviewers/admins (Better Auth session via existing proxy), replacing the need to hand-craft article JSON/API calls for new MDX drafts.
   - Uses **TanStack Form** (`@tanstack/react-form@1.33.6`) for typed field state, onChange validators (required fields, slug pattern, http(s) URL, optional UUID for linked technology), blur handling, submit state and form reset.
   - Submitting creates a new article record with pending `article` field revisions (`title`, `slug`, `summary`, `body` MDX, `author`, `publishedOn`, optional `technologyId`) plus a frozen `DataSource` snapshot (kind, publisher, URL, locator, retrieval timestamp); no revision is auto-verified or auto-published. Success view shows record UUID, revision count and link to `/review`.
   - Homepage nav adds Submit and Assistant links; en/zh messages added for all new surfaces.

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run build
bun run size:check
bun run semantic:reindex
bun run semantic:verify
bunx playwright test
```

`bun run semantic:verify` (apps/api/src/verify-m12.ts) runs against real PostgreSQL + pgvector + Meilisearch: it publishes synthetic technology/article fixtures, verifies semantic reindex embedding counts and unchanged-content skip behavior, asserts pgvector similarity search/type filtering and the HTTP contract, tests grounded assistant prompts/citations via injected generator, verifies no-model no-record behavior and fail-closed `AI_UNAVAILABLE` paths, then cleans up fixtures and restores both derived indexes. Unit tests cover embedding determinism/config fail-closed and assistant grounding; RTL+MSW tests cover `AssistantPanel` success/citations and 503 states; Playwright E2E covers the new `/assistant` and `/submit` pages along with the existing catalog/review flows.
