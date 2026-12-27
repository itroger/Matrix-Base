# Approved technology baseline

Confirmed technology choices from the MatrixBase planning conversation, 2026-12-20.
Approval is not equivalent to installed, integrated, or production-tested.

| #   | Domain                 | Approved choice                              | Phase 1 integration                                                                                                      |
| --- | ---------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | Runtime                | Bun                                          | Runtime and scripts                                                                                                      |
| 2   | Monorepo               | Turborepo                                    | Task graph                                                                                                               |
| 3   | Web                    | Next.js App Router                           | App                                                                                                                      |
| 4   | Backend                | Hono                                         | App                                                                                                                      |
| 5   | Package manager        | Bun Package Manager                          | Workspace manifests                                                                                                      |
| 6   | Workspace              | Bun Workspaces                               | Configured                                                                                                               |
| 7   | Language               | TypeScript                                   | Shared config                                                                                                            |
| 8   | Styles                 | Tailwind CSS                                 | Configured                                                                                                               |
| 9   | UI                     | shadcn/ui                                    | CSS tokens and initial registry configuration; first Card primitive                                                      |
| 10  | Database               | PostgreSQL                                   | Local Compose configuration                                                                                              |
| 11  | ORM                    | Drizzle ORM                                  | Database package                                                                                                         |
| 12  | Validation             | Zod                                          | Shared health schema                                                                                                     |
| 13  | API contract           | REST + OpenAPI                               | REST liveness; OpenAPI generation pending                                                                                |
| 14  | Tables                 | TanStack Table                               | Deferred                                                                                                                 |
| 15  | Authentication         | Better Auth                                  | Deferred                                                                                                                 |
| 16  | Server state           | TanStack Query                               | Deferred                                                                                                                 |
| 17  | Client state           | Zustand                                      | Deferred                                                                                                                 |
| 18  | URL state              | nuqs                                         | Deferred                                                                                                                 |
| 19  | Localization           | next-intl                                    | Deferred                                                                                                                 |
| 20  | AI adaptation          | Matrix-Agent AI Gateway (native fetch + Zod) | Replaced Vercel AI SDK (`ai` / `@ai-sdk/openai`); all inference and neural embeddings route through Matrix-Agent `/v1/*` |
| 21  | Technical content      | Markdown / MDX                               | Markdown docs; MDX integration deferred                                                                                  |
| 22  | Lint/format            | Biome                                        | Configured                                                                                                               |
| 23  | CI/CD                  | GitHub Actions                               | CI workflow                                                                                                              |
| 24  | Telemetry              | OpenTelemetry                                | Deferred                                                                                                                 |
| 25  | Vector search          | pgvector                                     | Local database init SQL                                                                                                  |
| 26  | API docs               | Scalar                                       | Deferred                                                                                                                 |
| 27  | Schema integration     | @hono/zod-openapi                            | Deferred                                                                                                                 |
| 28  | Themes                 | next-themes                                  | Deferred                                                                                                                 |
| 29  | Icons                  | Lucide                                       | Homepage icons                                                                                                           |
| 30  | Unit testing           | Bun Test                                     | Contract and API tests                                                                                                   |
| 31  | Charts                 | Plotly.js                                    | Deferred                                                                                                                 |
| 32  | React charts           | react-plotly.js                              | Deferred                                                                                                                 |
| 33  | Forms                  | TanStack Form                                | Deferred                                                                                                                 |
| 34  | Search                 | Meilisearch                                  | Local Compose configuration                                                                                              |
| 35  | Cache                  | Valkey                                       | Local Compose configuration                                                                                              |
| 36  | Job queue              | pg-boss                                      | Deferred; validate Bun behavior                                                                                          |
| 37  | Database driver        | Bun SQL                                      | Connector                                                                                                                |
| 38  | API client             | Hono RPC + Orval                             | Types exported; client/codegen deferred                                                                                  |
| 39  | Browser/E2E            | Playwright                                   | Deferred                                                                                                                 |
| 40  | React testing          | React Testing Library                        | Deferred                                                                                                                 |
| 41  | API mocking            | MSW                                          | Deferred                                                                                                                 |
| 42  | Object storage         | S3-compatible Storage                        | Provider selection deferred                                                                                              |
| 43  | Data engineering       | Python                                       | Service manifest                                                                                                         |
| 44  | Python package manager | uv                                           | Service manifest                                                                                                         |
| 45  | Containerization       | Docker + Docker Compose                      | Local service configuration                                                                                              |

No library is silently substituted. Additional dependency versions will be chosen
at integration time and validated against Bun, React, and Next.js. The lockfile
is authoritative for the initial installed dependency graph.
