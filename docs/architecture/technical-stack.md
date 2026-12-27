# Technical Stack

| Layer               | Choice                                      | Notes                                                     |
| ------------------- | ------------------------------------------- | --------------------------------------------------------- |
| Runtime             | Bun 1.4.5+                                  | API server, package manager, test runner, scripts         |
| Monorepo            | Turborepo                                   | Task graph for build, typecheck, test                     |
| Language            | TypeScript 7                                | Strict shared configuration                               |
| Web framework       | Next.js 16 App Router                       | React 19, server components, route handlers               |
| Styling             | Tailwind CSS 4                              | Keyboard-accessible UI primitives                         |
| UI kit              | shadcn/ui-style primitives                  | `packages/ui`                                             |
| API framework       | Hono 5                                      | Runs on Bun with SSE streaming                            |
| Validation          | Zod 4                                       | Shared domain and API contracts, OpenAPI generation       |
| Database            | PostgreSQL 18 + pgvector                    | Authoritative data and 768-dim embeddings                 |
| ORM                 | Drizzle ORM                                 | Schema, migrations, Bun SQL driver                        |
| Full-text search    | Meilisearch 1.16 (optional)                 | Derived index; PostgreSQL catalog search fallback         |
| Cache / rate limits | Valkey 8 (optional)                         | Derived cache and distributed limiter; memory fallback    |
| Background jobs     | pg-boss                                     | PostgreSQL-backed queues and schedules                    |
| Auth                | Better Auth                                 | Session cookies, email/password, bearer plugin            |
| AI gateway client   | Native fetch + Zod + shared SSE parser      | Matrix-Agent only; no provider SDKs                       |
| Browser tests       | Playwright                                  | Chromium                                                  |
| Unit tests          | Bun Test, Testing Library, MSW              | API, packages, Web components                             |
| Lint / format       | Biome                                       | Single check/format tool                                  |
| API client          | OpenAPI + Orval                             | Generated client in `apps/web/lib/generated`              |
| Data ingestion      | TypeScript + Bun (`@matrix-base/ingestion`) | Deterministic normalization, manifest submission          |
| Telemetry           | OpenTelemetry                               | Optional OTLP HTTP traces                                 |
| Local services      | Docker Compose                              | PostgreSQL required; Valkey/Meilisearch optional profiles |
| CI                  | GitHub Actions                              | Verify, integration, and E2E jobs                         |

## Repository packages

- `@matrix-base/api`: Hono API, worker, services, scripts, tests.
- `@matrix-base/web`: Next.js application, assistant components, proxies.
- `@matrix-base/database`: Drizzle schema/migrations, Bun SQL connector, storage checks.
- `@matrix-base/schemas`: Zod domain/API schemas and OpenAPI builder.
- `@matrix-base/ingestion`: strict TypeScript manifest schemas, unit normalization,
  deterministic identifiers, and pending-revision submission client.
- `@matrix-base/ui`: shared React primitives and `cn` utility.
- `data/manifests`: verified GPU, motherboard, AI model, benchmark, and content manifests.

## External service boundaries

- **Matrix-Agent** is the only AI provider boundary. Matrix-Base sends chat and embedding
  requests to its `/v1/*` HTTP API with a gateway token.
- **Valkey** and **Meilisearch** are optional disposable derived services; PostgreSQL is
  the source of truth for published records, revisions, sources, and jobs.
- **S3-compatible storage** is not required by the application.
