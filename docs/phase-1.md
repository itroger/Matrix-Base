# Phase 1 — Application foundation

## Scope

1. Capture the accepted technology baseline and architecture decision.
2. Create the workspace and shared TypeScript/quality configuration.
3. Establish independent Web and API entrypoints with shared schemas.
4. Prepare local data service definitions without creating or claiming verified hardware records.
5. Define the database and Python ingestion boundaries.
6. Add contract and API smoke tests and CI commands.

## Acceptance checks

- Dependency resolution produces a lockfile.
- Biome check, typecheck, unit tests, and build run successfully.
- Web shows navigable, honest empty states.
- API health and version endpoints return the expected JSON.
- Compose validates; infrastructure startup and database connectivity are verified when a Docker daemon is available.

## Next checkpoint

Approve the hardware/model/benchmark domain contracts, source provenance model,
database migrations, OpenAPI generation, data audit workflow, and first verified
GPU import. Add integration libraries only where needed, then prove compatibility
with Bun. Do not treat the health endpoint as a database readiness check.

## Initialization verification (2026-12-20)

- Dependency install completed from the local cache and `bun.lock` was generated; a frozen re-install succeeded. The root override for enhanced-resolve 5.27.2 resolves to a locally available compatible version; registry DNS was unavailable for 5.27.3. Re-evaluate the override when normal network access is available.
- Biome, all five workspace typechecks, and four Bun unit/HTTP-handler tests passed.
- Hono production bundle passed. Next.js production build using Webpack passed and produced the homepage plus four section routes as static HTML.
- The default build uses Webpack at this checkpoint because Turbopack's CSS worker could not bind a port in this sandbox. The optional `build:turbo` script preserves that alternative.
- Compose configuration passed validation. The Docker daemon was not running; PostgreSQL, Valkey and Meilisearch have not been started or health-checked.
- Live HTTP/browser verification was blocked by local listener restrictions. Hono handlers were exercised in-process instead. No third-party data has been imported.
