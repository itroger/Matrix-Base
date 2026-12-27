# Development Setup

## Prerequisites

- Bun 1.4.5 or newer (`bun --version`).
- Docker with Compose (or a compatible local runtime such as OrbStack).
- Python 3.12+ with `uv` for the ingestion service.
- Optional: a running Matrix-Agent gateway for live AI features.
- Optional: Playwright Chromium for browser tests (`bunx playwright install chromium`).

## First-time setup

```sh
bun install
cp -n .env.example .env
bun run db:up
bun run db:migrate
```

Then import the verified catalog data and build derived indexes:

```sh
bun run catalog:import
bun run catalog:import:models
bun run catalog:import:benchmarks
bun run search:reindex
bun run semantic:reindex
```

## Running locally

Recommended managed mode:

```sh
bun run start
bun run stop
```

`bun run start` checks Docker and Compose services, waits for readiness, and launches the
API and Web dev servers in the background. Logs are written to `.matrixbase/api.log` and
`.matrixbase/web.log`.

Foreground development:

```sh
bun run dev
```

Run the API and Web packages separately when needed:

```sh
bun --filter @matrixbase/api dev
bun --filter @matrixbase/web dev
```

Run the background worker in another terminal:

```sh
bun run worker
```

## Local service ports

| Service     | Default                                           |
| ----------- | ------------------------------------------------- |
| API         | `http://127.0.0.1:3080`                           |
| Web         | `http://localhost:3000`                           |
| PostgreSQL  | `127.0.0.1:5432` (Compose host port configurable) |
| Valkey      | `127.0.0.1:6379`                                  |
| Meilisearch | `127.0.0.1:7700`                                  |

If port 5432 is occupied, change both `POSTGRES_HOST_PORT` and the port in
`DATABASE_URL` in `.env`.

## Matrix-Agent

To enable grounded assistant answers, set `MATRIX_AGENT_URL`, `MATRIX_AGENT_TOKEN`, and
`AI_MODEL` in `.env`. For neural semantic search set `EMBEDDING_PROVIDER=matrix-agent`
and `AI_EMBEDDING_MODEL`, then reindex semantic documents and restart the API/worker.
Without these settings, keyword search works and AI endpoints fail closed with `503`.

## Troubleshooting

- Check service readiness with `bun run db:check`.
- Inspect `.matrixbase/*.log` for managed dev servers.
- After changing routes or contracts, run `bun run api:generate` and
  `bun run api:check`.
- If derived indexes drift after data changes, rerun `bun run search:reindex` and
  `bun run semantic:reindex`, then `bun run data:audit -- --strict`.
