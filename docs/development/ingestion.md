# Ingestion

`@matrix-base/ingestion` is the TypeScript data ingestion package. It parses verified
JSON manifests, validates them against strict Zod schemas, normalizes explicit units,
builds deterministic revision payloads, and submits them to the Matrix-Base revisions
API as `pending`. It never approves, reviews, or publishes catalog records directly.

## Manifest layout

Verified source manifests live under `data/manifests`:

- `data/manifests/gpus/*.json` — official GPU specifications.
- `data/manifests/motherboards/*.json` — ASUS motherboard hardware and spec manifests.
- `data/manifests/models/*.json` — official AI model family and variant metadata.
- `data/manifests/benchmarks/*.json` — benchmark definitions and results with complete
  test environments.

The ingestion registry also supports standalone manifests for `manufacturer`,
`architecture`, `cpuSpecs`, `hardwarePartnerVariant`, `technology`,
`marketObservation`, and `hardwareDevices` payloads (motherboards and devices reference
their parent hardware by slug or id).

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
optional `productFamily`, `releasedOn`, `displayName`, `officialUrl`, `launchPrice`,
`sortOrder`), and `gpuSpecs`. Required GPU specs are `memory` (`rawValue`,
`rawUnit`, optional explicit `normalizedUnit`) and `memoryType`. Optional claims are
`busWidthBits`, `bandwidthGBps`, `baseClockMHz`, `boostClockMHz`, `boardPowerW`,
`shaderCores`, `aiTops`, `rayTracingCores`, `cpuCores`, `cpuCoreBreakdown`, and
`fp4DensePflops`; each starts with `rawValue` and may carry `rawUnit`.

### AI model manifests

An AI model manifest contains `aiModel` (`name`, `slug`, `developer`) and a `variants`
array. Each variant has `name`, `slug`, and optional `parameters`, `precision`,
`contextTokens`, `releasedAt`, `openSource`, `architecture` (`MoE` or `Dense`),
`inputModalities`, and `outputModalities` fields. Unknown open-source status is omitted
rather than defaulted to closed source. Claims preserve `rawValue` and `rawUnit`;
`normalizedValue` may provide an explicit normalized integer string for values such as
`"9.24B"`.

### Motherboard manifests

A motherboard manifest contains `manufacturer`, `hardware` (stored with kind
`motherboard`), and `motherboardSpecs` (`platform`, `series`, `chipset`, `socket`,
`formFactor`, `memory`, `m2Slots`, `networking`). Hardware device manifests
(`hardwareDevices`) attach device rows to a chip/hardware slug with explicit category
and ordering.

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
  identities, and ambiguous references fail validation. `hardware.productFamily` is
  required for known manufacturer/kind combinations and must match them; unknown
  manufacturers may omit it, and publication rejects missing families for known
  manufacturers.
- Binary memory units (`MiB`, `GiB`) convert with powers of 2; decimal units (`MB`,
  `GB`) convert with powers of 10. Unknown or ambiguous units fail closed.
- `gpuSpecs.memory.normalizedUnit` may explicitly select the conversion unit while the
  vendor `rawUnit` is preserved in the revision.
- Missing optional measurements are omitted; they are never replaced with `0` or
  synthetic text such as `"none"`. Unknown/not-applicable claims are represented by
  omitting the field rather than fabricating a raw value.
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

Compare manifests against a migrated database in a read-only transaction (requires `DATABASE_URL`). Full runs report verified fields missing from manifests. Filtered runs omit that check. Conflicting claims exit nonzero without writes.

```sh
bun run catalog:diff
bun run catalog:diff -- --kind=motherboard --json
```

Import, verify and publish every manifest in `data/manifests` (idempotent; repeated
runs reuse existing verified field heads and do not create duplicate catalog rows):

```sh
bun run catalog:import
```

The trusted CLI uses the revision and publication services directly in a single
transaction. It locks revision, evidence and source tables against concurrent writes.
New values supersede the current verified head. Equivalent additional claims link
to the head through `revision_evidence`, retaining claim ID, source ID and timestamp.
Matching pending claims move only when their payload and source agree and no other
revision references them. Rejected or conflicting claims stop the import. Unchanged
records are not republished. Missing fields are reported, never removed automatically.
Remote submission still requires authentication and does not approve new claims.
A replay of linked evidence returns `409 EVIDENCE_EXISTS` and is excluded from the
client's submitted count.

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
