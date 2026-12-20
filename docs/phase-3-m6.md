# Phase 3 · M6: AI Models & Benchmarks Catalog

## Goals

1. Expose read-only catalog API endpoints and OpenAPI 3.1 contracts for AI models (`aiModel` + `modelVariant`) and benchmarks (`benchmark` + `benchmarkResult`) with field-level verified provenance.
2. Integrate approved baseline frontend libraries from `docs/technical-baseline.md`:
   - **TanStack Table** (`@tanstack/react-table@9.3.1`) for sortable data tables.
   - **nuqs** (`nuqs@2.10.3`) for URL-synced search, filter, scope, and sort state.
   - **Plotly.js + react-plotly.js** (`plotly.js-basic-dist-min@4.3.1`, `react-plotly.js@4.1.0`) for interactive, scope-isolated benchmark comparison charts.
3. Replace the static `/models` and `/benchmarks` placeholders with live App Router pages (`/models`, `/models/[slug]`, `/benchmarks`, `/benchmarks/[slug]`).
4. Extend the Python ingestion service to normalize AI model and benchmark manifests, and import the first batch of primary-source official AI models through the standard pending → review → publish pipeline.

## API & OpenAPI Additions

- `GET /api/v1/catalog/models` — lists published AI models with their published variants.
- `GET /api/v1/catalog/models/:slug` — returns a single published AI model, its variants, and active verified field provenance.
- `GET /api/v1/catalog/benchmarks` — lists published benchmarks with their verified results.
- `GET /api/v1/catalog/benchmarks/:slug` — returns a single published benchmark, its verified results (with joined hardware, manufacturer, optional model/variant, and full test environment), and active verified field provenance.
- All four routes and their Zod schemas are registered in `packages/schemas/src/openapi.ts` and exposed in `/api/v1/openapi.json` and `/api/v1/docs`.

## Verified Primary-Source AI Models

Imported idempotently via `bun run catalog:import:models` (`apps/api/src/import-m6.ts`) from `services/ingestion/manifests/models/`:

| Model     | Variant               | Developer            | Parameters            | Precision         | Context Window | Primary Source                                   |
| --------- | --------------------- | -------------------- | --------------------- | ----------------- | -------------- | ------------------------------------------------ |
| Llama 3.1 | Llama 3.1 8B Instruct | Meta                 | 8,030,261,248 (8.03B) | BF16 (`bfloat16`) | 131,072 (128K) | Official Hugging Face Model Card & `config.json` |
| Qwen2.5   | Qwen2.5 7B Instruct   | Alibaba Cloud (Qwen) | 7,610,000,000 (7.61B) | BF16 (`bfloat16`) | 131,072 (128K) | Official Hugging Face Model Card & `config.json` |
| Gemma 2   | Gemma 2 9B IT         | Google               | 9,240,000,000 (9.24B) | BF16 (`bfloat16`) | 8,192 (8K)     | Official Hugging Face Model Card & `config.json` |

## Benchmark Honesty Policy

- The ingestion pipeline (`build_benchmark_revisions`), API endpoints, interactive Plotly.js chart, and TanStack Table results view are implemented and verified.
- No benchmark results are fabricated or approximated from secondary summaries. `/benchmarks` displays an honest empty state until verifiable primary-source benchmark runs with exact OS, driver, runtime, and configuration metadata are ingested and reviewed.
- When benchmark results are present, `BenchmarkDetailCatalog` isolates chart plotting to a single explicit `scope` so incomparable runs are never plotted on the same axis.
