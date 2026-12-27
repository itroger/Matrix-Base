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
| `bun run ingestion:test` | Python ingestion unit tests                |

## Database and data

| Command                               | Purpose                                          |
| ------------------------------------- | ------------------------------------------------ |
| `bun run db:up`                       | Start PostgreSQL/Valkey/Meilisearch              |
| `bun run db:check`                    | Verify PostgreSQL, Valkey, Meilisearch readiness |
| `bun run db:down`                     | Stop Compose services without deleting volumes   |
| `bun run db:generate`                 | Generate Drizzle migration from schema           |
| `bun run db:migrate`                  | Apply migrations                                 |
| `bun run db:verify`                   | Verify storage constraints (rolled back)         |
| `bun run catalog:import`              | Import verified GPU manifests                    |
| `bun run catalog:import:models`       | Import verified model manifests                  |
| `bun run catalog:import:benchmarks`   | Import verified benchmark manifests              |
| `bun run auth:role -- <email> <role>` | Set a Better Auth user's role                    |
| `bun run search:reindex`              | Rebuild Meilisearch index                        |
| `bun run semantic:reindex`            | Rebuild pgvector semantic index                  |
| `bun run data:audit`                  | Catalog quality report                           |
| `bun run data:audit -- --strict`      | Fail on index drift or missing data              |

## Verification scripts

| Command                                           | Purpose                                          |
| ------------------------------------------------- | ------------------------------------------------ |
| `bun run api:verify`                              | Revision, review, publication API workflow       |
| `bun run auth:verify`                             | Better Auth, bearer tokens, RBAC, publish flow   |
| `bun run search:verify`                           | Search index, cache, publication sync            |
| `bun run content:verify`                          | Technology and market observation workflow       |
| `bun run jobs:verify`                             | pg-boss retries, DLQ, schedules, job runs        |
| `bun run observability:verify`                    | Request IDs, security headers, structured logs   |
| `bun run semantic:verify`                         | Semantic search, embeddings, citation validation |
| `bun run status:verify`                           | Dependency status and distributed rate limiting  |
| `bun run stream:verify`                           | End-to-end SSE latency/cancellation checks       |
| `bun run ai:evaluate`                             | Golden dataset AI/search evaluation              |
| `bun run gateway:verify -- --cross-repo`          | Cross-repo Matrix-Agent contract check           |
| `bun run gateway:verify -- --url ... --token ...` | Live Matrix-Agent contract check                 |

## Operations

| Command                           | Purpose                                                                  |
| --------------------------------- | ------------------------------------------------------------------------ |
| `bun run jobs:trigger -- <queue>` | Enqueue a job (`search-reindex`, `semantic-reindex`, `ingestion-submit`) |
| `bun run jobs:runs`               | List recent job runs                                                     |
| `bun run ops:backup-drill`        | PostgreSQL dump/restore/constraint drill                                 |
| `bun run ops:stress`              | Manual load scenario                                                     |
| `bun run ops:soak`                | Manual soak scenario                                                     |
| `bun run e2e`                     | Playwright browser and API resilience tests                              |

Scripts that need services read `DATABASE_URL`, `VALKEY_URL`, `MEILI_URL`, and
`MEILI_MASTER_KEY` from the environment (or `bun --env-file=.env ...`).
