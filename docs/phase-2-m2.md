# Phase 2 · M2 storage schema and migrations

M2 implements the PostgreSQL storage boundary defined in [M1](phase-2-m1.md) and [packages/schemas/src/domain.ts](../packages/schemas/src/domain.ts) using Drizzle ORM and Bun SQL. No catalog records are seeded.

## Schema overview

[packages/database/src/schema.ts](../packages/database/src/schema.ts) defines 4 PostgreSQL enums (`hardware_kind`, `data_source_kind`, `domain_entity`, `review_status`) and 10 tables:

- `manufacturers`
- `architectures`
- `hardware`
- `gpu_specs`
- `ai_models`
- `model_variants`
- `benchmarks`
- `benchmark_results`
- `data_sources`
- `data_revisions`

The initial SQL migration is generated at [packages/database/drizzle/0000_open_queen_noir.sql](../packages/database/drizzle/0000_open_queen_noir.sql).

## Enforced storage invariants

1. **Identity and slug uniqueness**: All domain tables use UUID primary keys (`gpu_specs` uses `hardware_id` as both primary key and foreign key). Every named entity table enforces `UNIQUE (slug)` and the lowercase kebab-case regex `^[a-z0-9]+(-[a-z0-9]+)*$`, plus non-empty trimmed names.
2. **GPU-only specs**: `hardware` exposes `UNIQUE (id, kind)`, and `gpu_specs` stores `hardware_kind` constrained to `'gpu'` with composite foreign key `(hardware_id, hardware_kind) -> hardware (id, kind) ON DELETE CASCADE ON UPDATE RESTRICT`. Non-GPU hardware cannot own `gpu_specs`, and a hardware row with `gpu_specs` cannot have its `kind` changed away from `'gpu'`.
3. **64-bit capacities and measured values**: `gpu_specs.memory_bytes`, `model_variants.parameters`, and `model_variants.context_tokens` use `bigint` (`mode: "number"`) with `> 0` checks so capacities above 2 GiB and multi-billion parameter counts do not overflow 32-bit integers. Floating-point measurements reject `NaN`, `Infinity`, and non-positive values (while `benchmark_results.value` allows `0` and negative finite values).
4. **Mandatory benchmark environment**: `benchmark_results.environment` enforces a JSON object containing non-empty string values for `os`, `driver`, `runtime`, and `configuration` (using `coalesce(..., false)` to prevent SQL `NULL` pass-through in `CHECK` constraints).
5. **Revision provenance and linear verified history**:
   - `data_revisions` rejects edits to `id` and `gpuSpecs.hardwareId`, rejects self-superseding (`supersedes_id <> id`), and uses composite foreign key `(supersedes_id, entity, record_id, field) -> data_revisions (id, entity, record_id, field)` so a revision can only supersede a prior revision of the exact same field.
   - `data_revisions` enforces review-state attribution (`pending` has null reviewer/timestamp/reason; `verified` requires reviewer + timestamp and null reason; `rejected` requires reviewer + timestamp + non-empty reason).
   - Partial unique indexes `data_revisions_verified_root_unique` and `data_revisions_verified_supersedes_unique` guarantee a strictly linear, non-branching verified chain per `(entity, record_id, field)` while allowing multiple conflicting `pending` revisions to coexist.

## Migration and verification commands

Migrations are applied via Bun SQL using `drizzle-orm/bun-sql/migrator` ([packages/database/src/migrate.ts](../packages/database/src/migrate.ts)), requiring no additional Node Postgres driver.

```sh
bun run db:up
bun run db:migrate
bun run db:verify
bun run db:check
```

`bun run db:verify` executes [packages/database/src/verify-storage.ts](../packages/database/src/verify-storage.ts) inside a rolled-back PostgreSQL transaction with savepoints, verifying every foreign key, uniqueness rule, `CHECK` constraint, and partial unique index without leaving fixture rows in the database.

## Next checkpoint (M3)

M3 builds the Hono domain services and API endpoints on top of this schema: reviewer permissions, evidence completeness checks, terminal transition rules, atomic publication transactions, OpenAPI generation, and the first verified GPU import.
