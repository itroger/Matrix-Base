# Phase 3 · M5 First verified GPU catalog import and Scalar API docs

M5 validates the complete MatrixBase data pipeline with primary-source GPU specifications across three vendors and mounts interactive Scalar API documentation on the Hono backend.

## Implemented capabilities

1. **Interactive Scalar API documentation** ([apps/api/src/app.ts](../apps/api/src/app.ts), [packages/schemas/src/openapi.ts](../packages/schemas/src/openapi.ts))
   - Integrated `@scalar/hono-api-reference` (`Scalar`) on `GET /api/v1/docs`, rendering the live OpenAPI 3.1 contract from `/api/v1/openapi.json`.
2. **Primary-source GPU manifests** ([services/ingestion/manifests/gpus/](../services/ingestion/manifests/gpus))
   - `nvidia-geforce-rtx-4090.json` — NVIDIA Ada GPU Architecture Whitepaper (`Appendix A, Table 2`), 24 GiB GDDR6X (`25,769,803,776` bytes).
   - `amd-radeon-rx-7900-xtx.json` — Official AMD Radeon RX 7900 XTX specifications page, 24 GiB GDDR6 (`25,769,803,776` bytes); omits `baseClockMHz` rather than conflating AMD Game Frequency with reference base clock.
   - `intel-arc-b580.json` — Official Intel ARK specification (`SKU 241598`), 12 GiB GDDR6 (`12,884,901,888` bytes); omits `baseClockMHz`, `boostClockMHz`, and scalar `shaderCores` rather than conflating Intel Graphics Clock or Xe-core counts.
3. **Idempotent ingestion, review, and atomic publication** ([services/ingestion/src/matrixbase_ingestion/pipeline.py](../services/ingestion/src/matrixbase_ingestion/pipeline.py), [apps/api/src/import-m5.ts](../apps/api/src/import-m5.ts))
   - Added optional `gpuSpecs.memory.normalizedUnit` so JEDEC binary DRAM capacities (`GiB`, $2^{30}$ bytes) normalize to exact integer bytes while preserving vendor-printed `rawUnit` (`"GB"`).
   - Assigned deterministic UUIDv5 revision IDs and idempotent `409` conflict recovery in `submit_revisions`, plus multi-manifest CLI submission.
   - Added `bun run catalog:import` to run the Python ingestion CLI with `submitter`-only credentials, verify pending revisions with `reviewer` credentials, and atomically publish `manufacturer` → `architecture` → `hardware` → `gpuSpecs`.

## Verification

```sh
bun run catalog:import
bun run db:verify
bun run api:verify
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run build
```
