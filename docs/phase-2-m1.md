# Phase 2 · M1 data foundation

The [shared Zod contracts](../packages/schemas/src/domain.ts) define the proposed
M2 storage boundary. Review the identity, unit and publication rules below before
generating migrations. No catalog records are seeded.

## Local verification

With Bun 1.4.5 and Docker Compose running, copy .env.example to .env on first
setup, run `bun install --frozen-lockfile`, then run these commands from the root.

```sh
bun run db:up
bun run db:check
```

The check uses a temporary loopback HTTP server, the Bun SQL pool and a Valkey
PING, then checks Meilisearch health. Run `bun run db:down` to stop containers
while retaining named volumes. Extension initialization runs only on first
creation of the PostgreSQL volume. For an older volume missing vector, apply
[infrastructure/postgres/init.sql](../infrastructure/postgres/init.sql) to
the local database with a role allowed to install extensions.

Each API process owns one pool of up to 10 connections with a 3 second connect
timeout and 30 second idle timeout. GET /health tests process liveness.
GET /ready returns 200 only when PostgreSQL reports vector installed, otherwise
503, including when DATABASE_URL is absent. Search and cache are optional for
catalog reads. The readiness check does not validate migrations.

## Logical ER diagram

```mermaid
erDiagram
  manufacturers ||--o{ architectures : designs
  manufacturers ||--o{ hardware : produces
  hardware ||--o| gpu_specs : extends
  architectures ||--o{ gpu_specs : implements
  ai_models ||--o{ model_variants : contains
  hardware ||--o{ benchmark_results : tested_on
  model_variants o|--o{ benchmark_results : runs
  benchmarks ||--o{ benchmark_results : defines
  data_sources ||--o{ data_revisions : supports
  data_revisions o|--o{ data_revisions : supersedes
```

Use UUID primary keys and unique slugs per named entity type. A hardware row
represents one SKU, including its memory configuration. Only GPU rows may own
GPU specs. Their hardwareId is both primary key and foreign key. Keep the chip
designer separate from the board vendor. A model variant identifies a specific
precision and release. A benchmark definition fixes metric, unit, direction and
version. Changes to these require a new definition so prior results retain
their meaning. Each observation records scope, environment and UTC time.

## GPU field dictionary

| Field          | Meaning                           | Required |
| -------------- | --------------------------------- | -------- |
| hardwareId     | SKU reference                     | yes      |
| architectureId | Architecture reference            | yes      |
| memoryBytes    | Exact capacity in bytes           | yes      |
| memoryType     | Published memory technology       | yes      |
| busWidthBits   | Total memory bus width in bits    | no       |
| bandwidthGBps  | Memory bandwidth in decimal GB/s  | no       |
| baseClockMHz   | Reference base frequency in MHz   | no       |
| boostClockMHz  | Advertised boost frequency in MHz | no       |
| boardPowerW    | Board power in watts              | no       |
| shaderCores    | Vendor-defined shader count       | no       |

Preserve source precision and original units. Convert GiB using 2^30 bytes and
GB using 10^9 bytes only when the convention is established. Hold ambiguous
capacities for review. Omit unknown fields. Never substitute zero or equate
thermal design power with board power. Compare shader counts only within
compatible architectures.

## Evidence and review

Each revision targets one entity, record UUID and field. The embedded source
maps to data_sources by source ID. Freeze publisher, URL, retrieval timestamp
and page/table locator per snapshot. Keep rawValue and rawUnit for measured
quantities alongside the typed normalized value. A new retrieval gets a new
source ID. No secrets or private URLs belong in published evidence.

1. Start every import as pending. For specifications prioritize official
   documents, independent tests, aggregators, then community reports. For
   measured results prefer the original reproducible test with full environment.
2. Match SKU, scope, version and units before comparing claims. Preserve
   conflicting evidence as separate pending revisions. Never auto-replace
   approved values by source rank or recency.
3. An authorized reviewer verifies with identity and UTC timestamp or rejects
   with identity, timestamp and reason. Both decisions are terminal. Corrections
   create new revisions referencing the previous revision of the same field.
4. Publish only verified fields once required fields and references are valid.
   Keep the prior verified value until a replacement is approved. Serialize
   approvals per field and reject stale predecessor IDs in the write transaction.

M1 validates individual payloads. M2 must enforce references and uniqueness in
storage. M3 must enforce reviewer permissions, evidence completeness, transition
rules and atomic publication in the service. Client-provided review status alone
never authorizes publication.

## Local acceptance

On Bun 1.4.5 the eight tests, five workspace typechecks, Biome and both
production builds passed. The local PostgreSQL service already occupied 5432.
Setting POSTGRES_HOST_PORT=15432 and using 127.0.0.1:15432 in DATABASE_URL
in the ignored .env allowed the Compose instance to run alongside it.
The HTTP readiness check, Valkey PING and Meilisearch health check passed.
The pgvector distance between [1,2] and [4,6] returned 5.
