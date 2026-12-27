# Matrix-Base

Matrix-Base is a data-driven technology platform for computing hardware, AI models,
performance benchmarks, emerging technology, and market observations. It combines a
bilingual Next.js web application, a Bun/Hono API, PostgreSQL with field-level
provenance, optional Meilisearch full-text search with a PostgreSQL-backed catalog
fallback, pgvector semantic search, and a grounded AI assistant routed through the
Matrix-Agent gateway.

## Requirements

- Bun 1.4.5+ and Docker with Compose.
- Matrix-Agent is an external service; Matrix-Base stores no model-provider API keys.
- Use `.env.example` for local development and `.env.production.example` as the
  deployment configuration template.

## Quick start

Prerequisites: Bun 1.4.5+, Docker with Compose, and optionally a running Matrix-Agent
gateway for AI answers and neural embeddings.

```sh
bun install
cp -n .env.example .env
bun run start
```

- Web: <http://localhost:3000>
- API health: <http://localhost:3080/health>
- API status: <http://localhost:3080/api/v1/status>
- API reference: <http://localhost:3080/api/v1/docs>

`bun run start` starts PostgreSQL plus any optional Valkey/Meilisearch services enabled
in `.env`, waits for readiness, runs the API and Web development servers in the
background, and stores logs and PID files in `.matrix-base/`. Use `bun run stop` to stop
the managed servers and Compose stack. On macOS, `start.command` and `stop.command` wrap
the same lifecycle.

For foreground development run `bun run dev` from the repository root. Start PostgreSQL
with `bun run db:up`; enable optional services with `bun run cache:up`,
`bun run search:up`, or `bun run services:up`.

## Features

- **Hardware catalog**: GPUs, CPUs, ASUS motherboards, hardware devices, partner board
  variants, architecture and manufacturer metadata, and verified technical
  specifications. All catalog rows are served from PostgreSQL.
- **AI models and benchmarks**: model families, variants, benchmark definitions and
  results with explicit environments and provenance.
- **Technology and market content**: reviewed technologies and bilingual market
  observations rendered from MDX-safe Markdown.
- **Field-level provenance and review**: every published field is backed by a verified
  revision with an immutable source snapshot. Reviewers verify or reject revisions;
  publication is atomic and fails closed for incomplete records.
- **Data ingestion**: `@matrix-base/ingestion` validates strict manifests for
  manufacturers, architectures, GPUs, CPUs, partner variants, motherboards, hardware
  devices, AI models/variants, benchmarks, technologies, and market observations;
  normalizes explicit units deterministically, preserves raw provenance, supports
  dry-run diff summaries, and submits pending revisions through the API with idempotent
  deterministic identifiers.
- **Single source of truth**: the Web app contains no static business database; model
  topics, hardware pages, ASUS motherboards, and Apple device relations are rendered
  only from published API records.
- **Search**: optional Meilisearch keyword search with cached PostgreSQL-backed catalog
  search fallback (GPUs, CPUs, motherboards, models, technologies, news), pgvector
  semantic search, and a grounded assistant with citation validation.
- **Matrix-Agent AI integration**: native `fetch`, Zod, and SSE clients; no direct
  model-provider SDKs in this repository.
- **Operations**: Better Auth sessions, bearer tokens for service actors, RBAC,
  optional distributed Valkey rate limiting with in-memory fallback, graceful shutdown,
  OpenTelemetry tracing, pg-boss background jobs, and a backup/restore drill.

## Repository layout

```text
apps/
  api/        Bun + Hono REST API, workers, verification scripts, import entry points
  web/        Next.js App Router UI, bilingual copy, same-origin API proxy
packages/
  database/   Drizzle schema, migrations, Bun SQL connector, storage verification
  ingestion/  TypeScript manifest validation, unit normalization, revision submission
  schemas/    Shared Zod domain/API contracts and OpenAPI document builder
  ui/         Shared UI primitives and utility styles
data/
  manifests/  Verified GPU, CPU/motherboard, AI model, benchmark, and content manifests
infrastructure/
  docker/     API and Web production images
  postgres/   Local PostgreSQL extension initialization
scripts/      Local lifecycle, OpenAPI export, build size budget, load testing
e2e/          Playwright browser and API resilience suites
docs/         Current architecture, development, and operations documentation
```

## Documentation

- Architecture: [overview](docs/architecture/overview.md),
  [technical stack](docs/architecture/technical-stack.md),
  [frontend](docs/architecture/frontend.md),
  [backend](docs/architecture/backend.md),
  [database](docs/architecture/database.md),
  [search](docs/architecture/search.md),
  [AI architecture](docs/architecture/ai-architecture.md),
  [Matrix-Agent integration](docs/architecture/matrix-agent-integration.md),
  [streaming](docs/architecture/streaming.md)
- Development: [setup](docs/development/setup.md),
  [commands](docs/development/commands.md),
  [ingestion](docs/development/ingestion.md),
  [testing](docs/development/testing.md),
  [coding standards](docs/development/coding-standards.md)
- Operations: [deployment](docs/operations/deployment.md),
  [configuration](docs/operations/configuration.md),
  [monitoring](docs/operations/monitoring.md),
  [backup and restore](docs/operations/backup-restore.md)

## Verification

```sh
bun install --frozen-lockfile
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run verify stream
bun run api:check
bun run build
bun run size:check
```

Unified verification CLI (`bun run verify <target>`): `db`, `api`, `auth`, `search`,
`semantic`, `content`, `jobs`, `status`, `observability`, `stream`, `gateway`, `data`,
or `all`. Database verification requires PostgreSQL; search/content/jobs verification
requires configured Meilisearch, and live AI verification requires Matrix-Agent. See
[docs/development/testing.md](docs/development/testing.md) for the complete command
reference and environment requirements.
