# Database

PostgreSQL 19 with the `vector` (pgvector) extension is the authoritative store.
Schema and migrations live in `packages/database`.

## Database layout

| Table                                                                | Purpose                                                                             |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `manufacturers`, `architectures`                                     | Catalog taxonomy                                                                    |
| `hardware`                                                           | GPU/CPU/NPU/motherboard records with display metadata and structured product family |
| `gpu_specs`, `cpu_specs`, `motherboard_specs`                        | Type-specific specifications keyed by `hardware_id`                                 |
| `hardware_devices`                                                   | Device/chip relationships with explicit category and order                          |
| `hardware_partner_variants`                                          | Board partner variants linked to hardware                                           |
| `ai_models`, `model_variants`                                        | AI model families and variants (architecture/modality/release/open-source fields)   |
| `benchmarks`, `benchmark_results`                                    | Benchmark definitions, environments, results                                        |
| `technologies`                                                       | Published technology records                                                        |
| `market_observations`                                                | Published market/news records rendered by `/news`                                   |
| `data_sources`                                                       | Immutable source snapshots                                                          |
| `data_revisions`                                                     | Field-level revisions with review status and supersede chain                        |
| `revision_evidence`                                                  | Additional source claims linked to verified revisions                               |
| `semantic_documents`                                                 | Derived 768-dimension embeddings for published records                              |
| `job_runs`                                                           | pg-boss job execution audit with JSONB result                                       |
| `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications` | Better Auth tables                                                                  |

## Constraints and invariants

- UUID primary keys; slug formats are enforced with check constraints.
- `hardware.product_family` stores the structured classification used by hardware topic
  pages instead of inferring families from product names; publication requires the
  family for known manufacturer/kind combinations and validates compatibility with
  manufacturer and hardware kind.
- `gpu_specs`, `cpu_specs`, and `motherboard_specs` enforce their parent
  `hardware.kind` via composite foreign keys, and the kind cannot be changed while spec
  rows exist. Motherboard specs additionally require `hardware_kind = 'motherboard'`.
- `model_variants` validates `architecture` (`MoE`/`Dense`) and allowed modality values
  (`text`, `image`, `audio`, `video`, `3d`); open-source status and fields are nullable
  so unknown values are not coerced to false.
- `benchmark_results.environment` must contain non-empty `os`, `driver`, `runtime`, and
  `configuration` strings.
- `data_sources.url` must be HTTP(S).
- `data_revisions` enforces:
  - status/reviewer/reviewedAt/rejectionReason consistency;
  - immutable identity fields (`id`, and `hardwareId` for `gpuSpecs`, `cpuSpecs`,
    `motherboardSpecs`);
  - same-field supersede chains through a composite foreign key;
  - at most one verified root and one verified successor per target field;
  - no self-supersede and no cross-field supersede.
- `semantic_documents` stores `vector(768)` with an HNSW cosine index.
- JSONB `data_revisions.value` and `job_runs.result` use the custom Bun JSONB type to
  avoid double-parsing scalar strings such as `"5.0"`.

## Migrations

- Config: `packages/database/drizzle.config.ts` reads `DATABASE_URL`.
- Generated SQL: `packages/database/drizzle/*.sql` and metadata in
  `packages/database/drizzle/meta`.
- Apply: `bun run db:migrate`.
- Generate after schema edits: `bun run db:generate`.
- Verify migration history, schema baseline, and constraints: `bun run db:verify`.

`bun run db:verify` compares every journal migration SQL file hash/timestamp with
`drizzle.__drizzle_migrations`, verifies the expected table/enum/column/extension
baseline, then inserts fixture rows inside a transaction, checks constraint failures for
invalid data, and rolls back so no fixture data persists.

The migration history is append-only. Migrations are tracked by their SQL hashes and
timestamps in `drizzle.__drizzle_migrations`. The `vector` and `pg_trgm` extensions are
created by migrations, so a fresh empty database does not depend on Compose init SQL.
Both an empty database and a backup-restored database must upgrade to the same
structure; re-running `db:migrate` is a no-op.

### Migration baseline decision

Do not squash or delete the existing migration chain (`0000`–`0017`) while local,
staging, or production databases may contain catalog/revision data or backups whose
restore path is unverified. A baseline merge is only safe after every deployment
environment can be rebuilt or has a restore drill proving upgrade compatibility. Treat
a future squash as a coordinated release operation with a fresh baseline migration,
archive of the previous chain, and `db:verify` plus backup-drill coverage.

## Published data integrity

- `CatalogService.publishRecord` requires all required fields of an entity to have
  verified active revision heads, then updates the target table atomically.
- Review decisions are terminal; conflicting review attempts return `409`.
- Source snapshots are immutable; reusing a source ID with different snapshot values
  returns `409 SOURCE_CONFLICT`.
- Published catalog updates bump the cache generation and trigger search/semantic sync
  hooks when configured.
- `GET /api/v1/catalog/quality` and `bun run verify data -- --strict` report completeness,
  provenance coverage, freshness, and derived-index consistency.

## Backups and restore

PostgreSQL is the only authoritative store. Valkey, Meilisearch, and semantic vector
rows are derived and rebuilt from PostgreSQL. See
`docs/operations/backup-restore.md`.
