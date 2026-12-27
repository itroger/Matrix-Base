# Commands

All commands run from the repository root with Bun installed.

## Install and development

| Command                         | Purpose                                             |
| ------------------------------- | --------------------------------------------------- |
| `bun install`                   | Install workspace dependencies                      |
| `bun install --frozen-lockfile` | Verify lockfile-compatible install                  |
| `bun run start`                 | Start local services + API/Web in background        |
| `bun run stop`                  | Stop managed API/Web + Compose stack                |
| `bun run dev`                   | Run API and Web dev servers in foreground via Turbo |
| `bun run worker`                | Run the pg-boss worker process                      |

## Quality gates

| Command                  | Purpose                                    |
| ------------------------ | ------------------------------------------ |
| `bun run check`          | Biome lint and format check                |
| `bun run format`         | Biome auto-fix                             |
| `bun run typecheck`      | TypeScript + Next type generation          |
| `bun run test`           | All Bun unit/component tests through Turbo |
| `bun run build`          | Production build for API and Web           |
| `bun run size:check`     | Check API bundle and Web chunk budgets     |
| `bun run api:generate`   | Export OpenAPI and regenerate Orval client |
| `bun run api:check`      | Regenerate and verify no tracked diff      |
| `bun run ingestion:test` | `@matrix-base/ingestion` Bun tests         |

## Database and data

| Command                               | Purpose                                                |
| ------------------------------------- | ------------------------------------------------------ |
| `bun run db:up`                       | Start required PostgreSQL                              |
| `bun run cache:up`                    | Start optional Valkey (`cache` profile)                |
| `bun run search:up`                   | Start optional Meilisearch (`search` profile)          |
| `bun run services:up`                 | Start PostgreSQL and both optional services            |
| `bun run db:check`                    | Verify PostgreSQL; report configured optional services |
| `bun run db:down`                     | Stop Compose services without deleting volumes         |
| `bun run db:generate`                 | Generate Drizzle migration from schema                 |
| `bun run db:migrate`                  | Apply migrations                                       |
| `bun run db:verify`                   | Verify migration history, schema and constraints       |
| `bun run catalog:import`              | Import, verify and publish all verified manifests      |
| `bun run catalog:diff`                | Compare manifests and database fields                  |
| `bun run auth:role -- <email> <role>` | Set a Better Auth user's role                          |
| `bun run search:reindex`              | Rebuild Meilisearch index                              |
| `bun run semantic:reindex`            | Rebuild pgvector semantic index                        |
| `bun run verify data`                 | Catalog quality report                                 |
| `bun run verify data -- --strict`     | Fail on index drift or missing data                    |

## Verification scripts

The unified CLI is `bun run verify <target> [args...]` (legacy `api:verify`, `stream:verify`,
etc. remain aliases to the same runner). `bun run verify all` runs the local service and
API verification sequence; `verify gateway` (external Matrix-Agent contract) and
`verify data -- --strict` run separately.

| Command                                           | Purpose                                                                                      |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `bun run verify db`                               | Migration/schema baseline and constraint checks                                              |
| `bun run verify catalog`                          | Catalog evidence, replay and supersession                                                    |
| `bun run verify api`                              | Revision, review, publication API workflow                                                   |
| `bun run verify auth`                             | Better Auth, bearer tokens, RBAC, publish flow                                               |
| `bun run verify search`                           | Search index, cache, publication sync                                                        |
| `bun run verify content`                          | Technology and market observation workflow                                                   |
| `bun run verify jobs`                             | pg-boss retries, DLQ, schedules, job runs                                                    |
| `bun run verify observability`                    | Request IDs, security headers, structured logs                                               |
| `bun run verify semantic`                         | Semantic search, embeddings, citation validation                                             |
| `bun run verify status`                           | Dependency status and (when configured) distributed rate limiting                            |
| `bun run verify stream`                           | End-to-end SSE latency/cancellation checks                                                   |
| `bun run verify data -- --strict`                 | Data quality and derived index consistency                                                   |
| `bun run verify all`                              | Run service verification sequence (skips Meilisearch-only targets when `MEILI_URL` is unset) |
| `bun run ai:evaluate`                             | Golden dataset AI/search evaluation                                                          |
| `bun run verify gateway -- --cross-repo`          | Cross-repo Matrix-Agent contract check                                                       |
| `bun run verify gateway -- --url ... --token ...` | Live Matrix-Agent contract check                                                             |

## Operations

| Command                           | Purpose                                                                  |
| --------------------------------- | ------------------------------------------------------------------------ |
| `bun run jobs:trigger -- <queue>` | Enqueue a job (`search-reindex`, `semantic-reindex`, `ingestion-submit`) |
| `bun run jobs:runs`               | List recent job runs                                                     |
| `bun run ops:backup-drill`        | PostgreSQL dump/restore/constraint drill                                 |
| `bun run ops:stress`              | Manual load scenario                                                     |
| `bun run ops:soak`                | Manual soak scenario                                                     |
| `bun run e2e`                     | Playwright browser and API resilience tests                              |

Scripts read `DATABASE_URL` from the environment (or `bun --env-file=.env ...`).
`VALKEY_URL`, `MEILI_URL`, and `MEILI_MASTER_KEY` are optional and only required by
Meilisearch/Valkey-specific verification targets or when those services are enabled.
