# MatrixBase

A data-driven technology platform for computing hardware, AI models, performance benchmarks and emerging technology.

## Development

Prerequisites: Bun 1.4.5, Docker with Compose (for local data services), and uv for the optional Python ingestion service.

```sh
bun install
cp -n .env.example .env
bun run start
```

- Web: http://localhost:3000
- API: http://localhost:3080/health
- Version endpoint: http://localhost:3080/api/v1
- API docs (Scalar): http://localhost:3080/api/v1/docs
- Search: http://localhost:3000/search (run `bun run search:reindex` to build the Meilisearch index from published records)

On macOS, double-click `start.command` or `stop.command` in Finder.
From the repository root use `bun run start` and `bun run stop` on macOS or
Linux with Python 3.9+. Start Docker first if you do not use OrbStack.

Start checks the three Compose services, then runs the API and Web dev servers
in the background and waits for HTTP readiness. Logs are in
`.matrixbase/api.log` and `.matrixbase/web.log`. Stop shuts down these managed
servers and the project's Compose stack, retaining data volumes and leaving
Docker running. If startup fails after Compose starts, use `bun run stop` to
clean up. If port 5432 is occupied, change both POSTGRES_HOST_PORT and the
DATABASE_URL port in .env to an available port such as 15432.

For foreground development use `bun run dev` and stop it with Ctrl+C.
The development shell and liveness endpoint do not depend on the database. The
catalog displays honest empty states until verified source data is published.

Start local data services separately:

```sh
bun run db:up
docker compose ps
```

The Compose services are bound to loopback and use development-only credentials.
Run `bun run db:down` to stop them without deleting data. Do not use this Compose
configuration for production.

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run build
```

Run database migration and storage verification commands with `DATABASE_URL` set (for example from `.env`):

```sh
bun run db:generate
bun run db:migrate
bun run db:verify
bun run api:verify
bun run catalog:import
bun run catalog:import:models
bun run catalog:import:benchmarks
bun run auth:verify
bun run auth:role -- reviewer@example.org reviewer
bun run search:reindex
bun run search:verify
bun run data:audit
bun run content:verify
bun run jobs:verify
bun run audit:verify
bun run semantic:reindex
bun run semantic:verify
bun run ai:evaluate
bun run status:verify
bun run submission:verify
bun run size:check
bun run data:audit -- --strict
bun run api:generate
bun run api:check

# Manual production drills (local Compose or staging)
bun run ops:backup-drill
bun run ops:stress
bun run ops:soak
```

For Matrix-Agent local text generation, set `AI_ASSISTANT_BASE_URL=http://127.0.0.1:8081/v1`, `AI_ASSISTANT_API_KEY=local-mlx`, and `AI_MODEL` to the loaded ID from `GET /v1/models` in the root `.env`. Restart the API after changes. This overrides the Responses API endpoint for the assistant only. The local service can take over a minute, so set `AI_ASSISTANT_TIMEOUT_MS=180000` for slow inference. Unset the assistant URL to return to the default `AI_BASE_URL` / OpenAI Responses API.

For Matrix-Agent embeddings, set `EMBEDDING_PROVIDER=matrix-agent` in the root `.env`. The defaults are `AI_EMBEDDING_BASE_URL=http://127.0.0.1:8084/v1` and `AI_EMBEDDING_MODEL=mlx-community/embeddinggemma-2-8bit`. The service uses a separate optional `AI_EMBEDDING_API_KEY`. Run `bun run semantic:reindex` and restart the API and any running workers when switching providers. This replaces the derived index after all vectors validate. The default Matrix-Agent model supplements empty keyword searches with cosine similarity ≥ 0.72. The dedicated semantic endpoint still returns ranked neighbors without that cutoff. If the embedding service is offline, keyword search stays available and reindexing fails without writing hash vectors.

Semantic search defaults to the deterministic offline `local` embedding provider. For production neural embeddings set `EMBEDDING_PROVIDER=ai-sdk` with `AI_EMBEDDING_API_KEY` (or `AI_API_KEY`/`OPENAI_API_KEY`) and rebuild with `bun run semantic:reindex`. The grounded `/assistant` endpoint fails closed with `503 AI_UNAVAILABLE` until the selected provider has an API key. Before production traffic, run `bun run ai:evaluate -- --strict` to verify the production embedding model, English/Chinese search relevance, assistant citation/answer accuracy, no-record honesty, token cost pricing and rate-limit configuration; see [docs/operations.md](docs/operations.md#ai-production-readiness-cost-and-rate-limit-verification).

End-to-end browser tests use Playwright (start from a built Web app with imported catalog data and a running local data stack):

```sh
bunx playwright install chromium
bun run build
bun run e2e
```

The Playwright suite covers catalog browsing, side-by-side comparison, review, multi-domain submission, network loss during submission with idempotent retry, concurrent review conflict handling, anonymous/submitter permission boundaries, search/assistant dependency outage states and mobile viewport overflow. CI additionally runs `status:verify` and `submission:verify` in the integration job and `data:audit -- --strict` after E2E.

Background jobs run in a separate worker process:

```sh
bun run worker
bun run jobs:trigger -- search-reindex
bun run jobs:runs
```

## Project structure

- `apps/web`: Next.js UI and navigation
- `apps/api`: Hono API, running on Bun
- `packages/ui`: shared components and design tokens
- `packages/schemas`: shared Zod contracts
- `packages/database`: Drizzle/Bun SQL connector and migration configuration
- `services/ingestion`: Python/uv service boundary
- `infrastructure/`: local service initialization
- `docs/`: technical baseline and architecture decisions

See [technical baseline](docs/technical-baseline.md), [architecture decision](docs/architecture/decisions/0001-foundation.md), and [phase plan](docs/phase-1.md).

The verified production build currently uses Next.js Webpack; the optional
`bun --filter @matrixbase/web build:turbo` command uses Turbopack. See the
phase document for the initialization environment limitations.

## Phase 2

- [M1 setup, domain contracts and evidence rules](docs/phase-2-m1.md)
- [M2 storage schema, migrations and constraint verification](docs/phase-2-m2.md)
- [M3 review workflow, atomic publication and OpenAPI](docs/phase-2-m3.md)
- [M4 Web hardware catalog and Python ingestion pipeline](docs/phase-2-m4.md)

## Phase 3

- [M5 first verified GPU catalog import and Scalar API docs](docs/phase-3-m5.md)
- [M6 AI models and benchmarks catalog (TanStack Table, nuqs, Plotly.js)](docs/phase-3-m6.md)
- [M7 Better Auth integration and Web review workbench](docs/phase-3-m7.md)

## Phase 4

- [M8 full-text search, derived index sync and Valkey catalog cache](docs/phase-4-m8.md)
- [M9 reviewed MDX content domains, i18n, themes and TanStack Query](docs/phase-4-m9.md)
- [M10 pg-boss background jobs, evidence object storage and verified benchmark import](docs/phase-4-m10.md)
- [M11 audit/comments collaboration, observability, security, CI/E2E and container operations](docs/phase-4-m11.md)

## Phase 5

- [M12 pgvector semantic search, grounded AI assistant and TanStack Form editorial submission](docs/phase-5-m12.md)
- [M13 Orval typed API client, complete bilingual localization and live catalog overview](docs/phase-5-m13.md)

## Phase 6

- [M14 distributed Valkey rate limiting, dependency status endpoint and graceful lifecycle](docs/phase-6-m14.md)
- [M15 side-by-side hardware and AI model comparison workspace](docs/phase-6-m15.md)
- [M16 multi-domain editorial submission workbench](docs/phase-6-m16.md)

Operations and recovery documentation: [docs/operations.md](docs/operations.md).
