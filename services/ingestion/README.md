# Ingestion

Verified data acquisition, deterministic unit normalization, and pending revision submission for MatrixBase. Python 3.12+ and `uv` are the approved baseline.

## Design rules

- Every submission targets `POST /api/v1/revisions` and enters PostgreSQL as `pending` — ingestion never auto-approves or auto-publishes records.
- Binary capacities (`GiB`, `MiB`) convert with powers of 2; decimal capacities (`GB`, `MB`) convert with powers of 10. When a vendor datasheet prints marketing `GB` for binary JEDEC DRAM, `gpuSpecs.memory.normalizedUnit` (`"GiB"`) converts via `2^30` while preserving `rawUnit: "GB"`. Ambiguous units raise `AmbiguousUnitError` so they are held for review.
- Deterministic UUIDv5 identifiers make repeated submissions of identical source snapshots idempotent.
- Omitted optional specifications are left out rather than substituted with `0`.
- Raw values (`rawValue`, `rawUnit`) and frozen source snapshots (`publisher`, `url`, `retrievedAt`, `locator`) are preserved alongside normalized values.
- Benchmark result manifests must provide complete `environment` metadata (`os`, `driver`, `runtime`, `configuration`) and an explicit `scope` plus `observedAt`; incomplete environments are rejected before submission.

## Manifests

- `manifests/gpus/*.json` — official primary-source GPU specifications.
- `manifests/models/*.json` — official model family and variant metadata.
- `manifests/benchmarks/*.json` — verified benchmark definitions and results (for example MLPerf Inference v5.0 closed-division results with published environment details).

## Usage

Dry-run a manifest JSON file without network calls:

```sh
PYTHONPATH=src python3 -m matrixbase_ingestion submit path/to/manifest.json --dry-run
```

Submit pending revisions to a running MatrixBase API:

```sh
INGESTION_TOKEN="<submitter-or-reviewer-token>" \
  PYTHONPATH=src python3 -m matrixbase_ingestion submit path/to/manifest.json --api-url http://127.0.0.1:4000
```

## Tests

```sh
PYTHONPATH=src python3 -m unittest discover -s tests -v
```
