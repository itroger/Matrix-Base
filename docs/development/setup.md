# Development Setup

## Prerequisites

- Bun 1.4.5 or newer (`bun --version`).
- Docker with Compose (or a compatible local runtime such as OrbStack).
- Optional: a running Matrix-Agent gateway for live AI features.
- Optional: Playwright Chromium for browser tests (`bunx playwright install chromium`).

## First-time setup

```sh
bun install
cp -n .env.example .env
bun run db:up
bun run db:migrate
```

Then import the verified catalog data and build the semantic index:

```sh
bun run catalog:import
bun run semantic:reindex
```

PostgreSQL is the only mandatory service. Meilisearch and Valkey are optional derived
services; enable them in `.env` and start them when needed:

```sh
bun run cache:up    # optional Valkey cache and distributed rate limits
bun run search:up   # optional Meilisearch keyword index
bun run services:up # both optional services
bun run search:reindex # only when Meilisearch is configured
```

Without Meilisearch, `GET /api/v1/search` uses PostgreSQL-backed catalog search over the
same published search documents. Without Valkey, catalog reads use PostgreSQL directly
and rate limits use the in-process memory store.

## Running locally

Recommended managed mode:

```sh
bun run start
bun run stop
```

`bun run start` checks Docker and Compose services, waits for readiness, and launches the
API and Web dev servers in the background. Logs are written to `.matrix-base/api.log` and
`.matrix-base/web.log`.

Foreground development:

```sh
bun run dev
```

Run the API and Web packages separately when needed:

```sh
bun --filter @matrix-base/api dev
bun --filter @matrix-base/web dev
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
| Valkey      | `127.0.0.1:6379` (optional, `cache` profile)      |
| Meilisearch | `127.0.0.1:7700` (optional, `search` profile)     |

If port 5432 is occupied, change both `POSTGRES_HOST_PORT` and the port in
`DATABASE_URL` in `.env`.

## Matrix-Agent

To enable grounded assistant answers, set `MATRIX_AGENT_URL`, `MATRIX_AGENT_TOKEN`, and
`AI_MODEL` in `.env`. For neural semantic search set `EMBEDDING_PROVIDER=matrix-agent`
and `AI_EMBEDDING_MODEL`, then reindex semantic documents and restart the API/worker.
Without these settings, keyword search works (Meilisearch when configured, otherwise
the PostgreSQL-backed catalog fallback) and AI endpoints fail closed with `503`.

## Troubleshooting

- Check required PostgreSQL readiness and configured optional services with
  `bun run db:check`; unset `VALKEY_URL`/`MEILI_URL` is valid and uses local fallbacks.
- Inspect `.matrix-base/*.log` for managed dev servers.
- After changing routes or contracts, run `bun run api:generate` and
  `bun run api:check`.
- If derived indexes drift after data changes, rerun `bun run search:reindex` and
  `bun run semantic:reindex`, then `bun run verify data -- --strict`.
