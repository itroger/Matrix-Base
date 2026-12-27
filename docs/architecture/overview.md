# Architecture Overview

Matrix-Base is a Bun workspace monorepo made of two applications and four shared
packages. PostgreSQL is the authoritative store; Valkey and Meilisearch are optional
derived services that can be rebuilt, and pgvector stores rebuildable semantic vectors.

## System context

```text
Browser
  │
  ▼
apps/web (Next.js App Router)
  ├── Server Components fetch the API over HTTP
  ├── /api/v1/* and /api/auth/* are same-origin Next Route Handler proxies
  └── AssistantPanel / AssistantDrawer stream over SSE through the proxy
  │
  ▼
apps/api (Hono + Bun)
  ├── CatalogService + revision workflow + atomic publication
  ├── CachedCatalogService (optional Valkey read-through cache)
  ├── SearchService / SemanticSearchService / AssistantService
  ├── Better Auth + bearer-token RBAC + rate limiting
  ├── PostgreSQL (Drizzle + Bun SQL)
  ├── Meilisearch (optional keyword index; PostgreSQL catalog fallback)
  ├── Valkey (optional cache and distributed rate limits)
  └── MatrixAgentClient (native fetch + Zod + SSE)
  │
  ▼
Matrix-Agent Gateway
  └── /health/ready, /v1/models, /v1/responses, /v1/embeddings
```

The worker process (`apps/api/src/worker.ts`) shares the same database and services and
runs scheduled or queued pg-boss jobs: search reindex, semantic reindex, and ingestion
submission.

The `@matrix-base/ingestion` package reads verified manifests from `data/manifests`,
validates them with shared Zod contracts, normalizes explicit units deterministically,
and submits pending field revisions to `POST /api/v1/revisions`. It never reviews,
approves, or publishes records directly.

## Domain model

The catalog covers:

- manufacturers and architectures;
- hardware (`gpu`, `cpu`, `npu`, `motherboard`) with GPU, CPU, and motherboard
  specification tables, partner variants, and device/chip relations;
- AI models, model variants, benchmarks, and benchmark results;
- technologies and market observations (rendered as news content);
- immutable data sources and field-level data revisions with verification state.

Every published catalog field is mutable only through a pending `data_revision` tied to
an immutable `data_source` snapshot. A revision is reviewed (`verify` or `reject`), and
publication happens when all required fields for a record have verified active revision
heads. Publication updates the catalog row, invalidates the cache namespace, and syncs
derived indexes.

## Key flows

- **Ingestion**: manifest -> `@matrix-base/ingestion` validation and normalization ->
  `POST /api/v1/revisions` (pending) -> reviewer decisions -> `POST /api/v1/publish` ->
  cache generation bump + search and semantic sync.
- **Catalog read**: Web server component -> API catalog route -> cached service -> DB /
  optional Valkey -> Zod response contract.
- **Search**: keyword query via optional Meilisearch, falling back to PostgreSQL-backed
  catalog search when it is unset or unavailable; semantic query embeds the query and
  uses pgvector cosine distance; assistant retrieval can fall back from keyword search
  to semantic search when the configured embedding provider supplies a similarity cutoff.
- **Assistant**: API retrieves verified sources, builds a grounded prompt, calls
  Matrix-Agent, validates `[n]` citations fail-closed, and streams normalized SSE events
  to the browser.
- **Authentication**: Better Auth session cookie or configured bearer token resolves an
  actor with role `submitter`, `reviewer`, or `admin`.

## Deployment topology

- `apps/web` is stateless and talks to the API through `API_BASE_URL`.
- `apps/api` is stateless except for PostgreSQL; when enabled, shared cache and
  rate-limit state live in Valkey and the keyword index lives in Meilisearch; semantic
  vectors remain in PostgreSQL.
- The worker is deployed as a separate process with the same environment.
- See `docs/operations/deployment.md` for container images, commands, and probes.
