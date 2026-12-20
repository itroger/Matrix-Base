# Phase 2 · M4 Web hardware catalog and Python ingestion pipeline

M4 closes the Phase 2 end-to-end loop by connecting `apps/web` to the Hono catalog API and implementing the `services/ingestion` Python normalization and submission pipeline. No unverified or synthetic catalog records are seeded.

## Implemented capabilities

1. **Web API client & unit formatters** ([apps/web/lib/api.ts](../apps/web/lib/api.ts))
   - Server-side typed HTTP client querying `API_BASE_URL` and validating responses with `@matrixbase/schemas` (`apps/web` never accesses PostgreSQL directly).
   - Graceful degradation when the API is unavailable (`status: "unavailable"`) and exact binary/decimal memory formatting (`GiB` vs `GB`).
2. **Hardware catalog & provenance detail pages** ([apps/web/app/hardware/page.tsx](../apps/web/app/hardware/page.tsx), [apps/web/app/hardware/[slug]/page.tsx](../apps/web/app/hardware/%5Bslug%5D/page.tsx))
   - `/hardware` renders live published GPU records from `GET /api/v1/catalog/gpus` and displays an honest empty state when zero records are published.
   - `/hardware/[slug]` renders full GPU specifications from `GET /api/v1/catalog/gpus/:slug` alongside field-level verified provenance (`source.kind`, publisher, locator, `rawValue`/`rawUnit`, and reference link) from `GET /api/v1/revisions`. Omitted optional fields render as `Not published` instead of `0`.
3. **Python ingestion service** ([services/ingestion/](../services/ingestion/README.md))
   - `normalize.py`: deterministic `GiB`/`MiB` ($2^n$) and `GB`/`MB` ($10^n$) conversion to exact integer bytes, raising `AmbiguousUnitError` for ambiguous units; deterministic UUIDv5 generation; strict slug and HTTP(S) URL checks.
   - `pipeline.py` & `cli.py`: normalizes GPU evidence manifests into `CreateRevisionRequest` payloads (never emitting `status` or `review` fields, omitting unknown optional specs) and submits them as `pending` via `POST /api/v1/revisions` with `Authorization: Bearer <INGESTION_TOKEN>`, plus `--dry-run` inspection.

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run build
```

All Biome checks, five workspace typechecks, Bun tests across `@matrixbase/schemas`, `@matrixbase/database`, `@matrixbase/api`, and `@matrixbase/web`, Python ingestion unit tests, and both Web/API production builds pass.
