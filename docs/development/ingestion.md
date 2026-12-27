# Ingestion

`@matrix-base/ingestion` is the TypeScript data ingestion package. It parses verified
JSON manifests, validates them against strict Zod schemas, normalizes explicit units,
builds deterministic revision payloads, and submits them to the Matrix-Base revisions
API as `pending`. It never approves, reviews, or publishes catalog records directly.

## Manifest layout

Verified source manifests live under `data/manifests`:

- `data/manifests/gpus/*.json` — official GPU specifications.
- `data/manifests/models/*.json` — official AI model family and variant metadata.
- `data/manifests/benchmarks/*.json` — benchmark definitions and results with complete
  test environments.

Every manifest starts with a source snapshot:

```json
{
  "source": {
    "kind": "official",
    "publisher": "NVIDIA Corporation",
    "url": "https://example.org/source",
    "retrievedAt": "2026-12-20T17:30:00Z",
    "locator": "Specifications table"
  }
}
```

`kind` is one of `official`, `independent`, `aggregator`, or `community`. `url` must
be HTTP(S), `retrievedAt` must be an ISO timestamp, and `publisher`/`locator` must be
non-empty. An optional `id` UUID may be supplied; otherwise the source ID is derived
deterministically from `url`, `retrievedAt`, and `locator`.

### GPU manifests

A GPU manifest contains `manufacturer`, `architecture`, `hardware` (`name`, `slug`,
optional `releasedOn`), and `gpuSpecs`. Required GPU specs are `memory` (`rawValue`,
`rawUnit`, optional explicit `normalizedUnit`) and `memoryType`. Optional claims are
`busWidthBits`, `bandwidthGBps`, `baseClockMHz`, `boostClockMHz`, `boardPowerW`,
`shaderCores`, `aiTops`, `rayTracingCores`, `cpuCores`, and `fp4DensePflops`; each
starts with `rawValue` and may carry `rawUnit`.

### AI model manifests

An AI model manifest contains `aiModel` (`name`, `slug`, `developer`) and a `variants`
array. Each variant has `name`, `slug`, and optional `parameters`, `precision`, and
`contextTokens` claims. Claims preserve `rawValue` and `rawUnit`; `normalizedValue` may
provide an explicit normalized integer string for values such as `"9.24B"`.

### Benchmark manifests

A benchmark manifest contains a `benchmark` definition (`name`, `slug`, `version`,
`metric`, `unit`, `higherIsBetter`) and a `results` array. Every result requires
`value` (`rawValue`, optional `rawUnit`), `scope`, `observedAt`, exactly one hardware
reference (`hardwareSlug` or `hardwareId`), at most one variant reference
(`variantSlug` or `variantId`), and a complete `environment` object with non-empty
`os`, `driver`, `runtime`, and `configuration` fields.

## Validation and normalization rules

- Manifest schemas are strict: unknown fields, missing required fields, blank strings,
  invalid slugs, invalid URLs, malformed timestamps, duplicate variant/result
  identities, and ambiguous references fail validation.
- Binary memory units (`MiB`, `GiB`) convert with powers of 2; decimal units (`MB`,
  `GB`) convert with powers of 10. Unknown or ambiguous units fail closed.
- `gpuSpecs.memory.normalizedUnit` may explicitly select the conversion unit while the
  vendor `rawUnit` is preserved in the revision.
- Missing optional measurements are omitted; they are never replaced with `0`.
- Integer parsing and decimal multiplication use exact arithmetic and reject values
  beyond exact safe integer precision.
- Generated revisions always keep `source`, `rawValue`, optional `rawUnit`, and the
  original retrieval metadata. Revisions contain no review or status fields and are
  created as `pending` by the API.
- Source, entity, revision, and benchmark result identifiers use deterministic UUIDv5
  values so repeated identical submissions are idempotent.
- Submission requires a submitter/reviewer/admin bearer token. A matching `409` is
  verified against the stored revision and reused; conflicting payloads fail.

## Commands

Import manifests into a migrated local or deployed API:

```sh
bun run catalog:import
bun run catalog:import:models
bun run catalog:import:benchmarks
```

Each command starts the API with scoped bearer credentials, submits pending revisions
via `@matrix-base/ingestion`, then verifies and publishes the resulting records as a
reviewer. The commands require `DATABASE_URL`.

Run ingestion package tests, typecheck, and dry run:

```sh
bun run ingestion:test
bun --filter @matrix-base/ingestion typecheck
```

Dry run validates manifests and returns normalized bundles without network calls:

```sh
bun -e '
import { runIngestion } from "./packages/ingestion/src/index.ts";
const result = await runIngestion({
  manifestPaths: ["data/manifests/gpus/nvidia-b200-sxm.json"],
  dryRun: true,
});
console.log(JSON.stringify(result, null, 2));
'
```
