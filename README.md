# MatrixBase

A data-driven technology platform for computing hardware, AI models, performance benchmarks and emerging technology.

## Development

Prerequisites: Bun 1.4.5, Docker with Compose (for local data services), and uv for the optional Python ingestion service.

```sh
bun install
cp .env.example .env
bun run dev
```

- Web: http://localhost:3000
- API: http://localhost:4000/health
- Version endpoint: http://localhost:4000/api/v1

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

Run database migration commands only after the domain schema is defined; supply
DATABASE_URL to Drizzle Kit explicitly (for example
`DATABASE_URL=postgres://matrixbase:matrixbase@localhost:5432/matrixbase bun run db:generate`).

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

See [M1 setup, domain contracts and evidence rules](docs/phase-2-m1.md).
