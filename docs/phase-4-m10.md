# Phase 4 · M10: Background Jobs (pg-boss), Evidence Object Storage and First Verified Benchmark Import

M10 adds durable background processing, archives raw evidence snapshots outside PostgreSQL, and imports the first verified benchmark result into the catalog. All derived/search/index/cache maintenance remains reproducible from authoritative records; no unverified data is seeded.

## Implemented capabilities

1. **Evidence snapshot storage (local + S3-compatible)** ([apps/api/src/services/evidence-service.ts](../apps/api/src/services/evidence-service.ts), [apps/api/src/app.ts](../apps/api/src/app.ts))
   - Provider-neutral `EvidenceStore` abstraction with:
     - `createLocalEvidenceStore(dir)` for the default local archive (`.matrixbase/evidence`, overridable with `EVIDENCE_STORE_DIR`).
     - `createS3EvidenceStore(...)` powered by Bun's native `S3Client` for any S3-compatible endpoint (`EVIDENCE_S3_ENDPOINT`, `EVIDENCE_S3_BUCKET`, optional region/keys).
   - `evidence_artifacts` table (`0003_nappy_iron_fist.sql`) stores revision-linked metadata: storage key, SHA-256 hex digest, byte size, media type and optional original filename, with `onDelete: cascade` from `data_revisions` and integrity checks.
   - API routes:
     - `POST /api/v1/revisions/{id}/evidence?filename=...` — authenticated submitter/reviewer/admin uploads raw bytes (max 5 MiB, rejects empty/oversized payloads), computes SHA-256, stores the object, and returns metadata.
     - `GET /api/v1/revisions/{id}/evidence` — lists archived evidence metadata for a revision.
     - `GET /api/v1/evidence/{id}` — downloads raw evidence bytes with `content-type`, safe attachment filename, `X-Content-Type-Options: nosniff`, and no-store caching.
   - Review Workbench now shows evidence snapshot links per revision, and all routes are registered in OpenAPI 3.1 / Scalar.

2. **pg-boss background worker on Bun** ([apps/api/src/services/job-queue.ts](../apps/api/src/services/job-queue.ts), [apps/api/src/jobs.ts](../apps/api/src/jobs.ts), [apps/api/src/worker.ts](../apps/api/src/worker.ts))
   - Integrated `pg-boss@10.4.2` (verified running under Bun 1.4.5 with PostgreSQL advisory-backed job storage, polling workers, retries, backoff, dead-letter queues, and cron schedules).
   - Durable `job_runs` audit table (`status` running/succeeded/failed, attempt, payload, result, error, timestamps) records every attempt; worker handlers wrap execution so failures are visible and still rethrown to pg-boss for retry/dead-letter routing.
   - Production queues:
     - `search-reindex` — rebuilds the derived Meilisearch index from published PostgreSQL records; scheduled every 6 hours by default (`JOBS_SEARCH_REINDEX_CRON`), retries with backoff, dead-letters `${queue}.dead-letter` on exhaustion.
     - `ingestion-submit` — runs the approved Python ingestion process boundary for all manifests under `services/ingestion/manifests` (or a validated payload subset) against `API_BASE_URL` using `INGESTION_TOKEN`; optionally scheduled via `JOBS_INGESTION_CRON` (disabled by default), with path-escape validation.
   - `bun run worker` starts the worker process (`apps/api/src/worker.ts`) with graceful SIGINT/SIGTERM shutdown. `bun run jobs:trigger -- <queue> [json]` enqueues jobs and `bun run jobs:runs [--queue] [--status] [--limit]` inspects run history. `PG_BOSS_SCHEMA` overrides the pg-boss schema.
   - `GET /api/v1/jobs/runs` exposes recent job runs to admin actors with queue/status/limit filtering, registered in OpenAPI/Scalar.
   - Fixed JSONB writes in `catalog-service` and `job-queue` to use explicit text-to-jsonb parameters so PostgreSQL stores true JSONB objects (required by `benchmark_results_environment_valid` and job payloads).

3. **Ingestion validation and first verified benchmark** ([services/ingestion/manifests/benchmarks/](../services/ingestion/manifests/benchmarks), [apps/api/src/import-m10.ts](../apps/api/src/import-m10.ts))
   - Python pipeline tests now cover verified benchmark manifests and reject missing/blank environment fields (`os`, `driver`, `runtime`, `configuration`), missing `configuration`, and malformed benchmark payloads.
   - Added official NVIDIA B200 SXM GPU manifest (`manifests/gpus/nvidia-b200-sxm.json`) sourced from NVIDIA HGX AI Factory component documentation (180GB HBM3e).
   - Added first verified benchmark manifest (`manifests/benchmarks/mlperf-inference-v5-0-llama2-70b-offline.json`):
     - **Benchmark**: MLPerf Inference v5.0 Datacenter Llama 2 70B Offline (version 5.0, metric Offline throughput, unit tokens/s).
     - **Result**: `12269.3 tokens/s` on 1x NVIDIA B200-SXM-180GB, FP4, closed datacenter, submission `5.0-0055`, observed 2025-04-02.
     - **Environment**: Ubuntu 24.04; NVIDIA Driver 570.82; TensorRT 10.8, CUDA 12.8, cuDNN 8.9.7; explicit system/platform/FP4/Offline configuration.
     - **Source**: MLCommons `inference_results_v5.0` repository result tree (`closed/NVIDIA/results/B200-SXM-180GBx1_TRT`), source kind `independent`.
   - `bun run catalog:import:benchmarks` submits manifests through the Python CLI as a submitter, verifies revisions with reviewer authorization, publishes `benchmark` then `benchmarkResult` in FK order, and asserts published catalog provenance.

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run build
bun run catalog:import
bun run catalog:import:benchmarks
bun run search:reindex
bun run jobs:verify
```

`bun run jobs:verify` runs [apps/api/src/verify-m10.ts](../apps/api/src/verify-m10.ts) against the migrated PostgreSQL database, Meilisearch, local evidence storage, and an isolated pg-boss schema: it uploads/lists/downloads evidence through the API (checking SHA-256, headers, authentication, 404/413 paths), runs the real `search-reindex` queue job, verifies retry-after-failure and dead-letter routing plus cron schedule registration, checks the `job_runs` audit API as admin, then removes synthetic rows, job runs, the temporary evidence directory, and the isolated pg-boss schema.
