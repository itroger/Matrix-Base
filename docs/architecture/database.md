# Database

PostgreSQL 18 with the `vector` (pgvector) extension is the authoritative store.
Schema and migrations live in `packages/database`.

## Database layout

| Table                                                                | Purpose                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------ |
| `manufacturers`, `architectures`                                     | Catalog taxonomy                                             |
| `hardware`                                                           | GPU/CPU/NPU records with display metadata and ordering       |
| `gpu_specs`, `cpu_specs`                                             | Type-specific specifications keyed by `hardware_id`          |
| `hardware_partner_variants`                                          | Board partner variants linked to hardware                    |
| `ai_models`, `model_variants`                                        | AI model families and variants                               |
| `benchmarks`, `benchmark_results`                                    | Benchmark definitions, environments, results                 |
| `technologies`                                                       | Published technology records                                 |
| `market_observations`                                                | Published market/news records rendered by `/news`            |
| `data_sources`                                                       | Immutable source snapshots                                   |
| `data_revisions`                                                     | Field-level revisions with review status and supersede chain |
| `semantic_documents`                                                 | Derived 768-dimension embeddings for published records       |
| `job_runs`                                                           | pg-boss job execution audit with JSONB result                |
| `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications` | Better Auth tables                                           |

## Constraints and invariants

- UUID primary keys; slug formats are enforced with check constraints.
- `gpu_specs` and `cpu_specs` enforce their parent `hardware.kind` via composite foreign
  keys, and the kind cannot be changed while spec rows exist.
- `benchmark_results.environment` must contain non-empty `os`, `driver`, `runtime`, and
  `configuration` strings.
- `data_sources.url` must be HTTP(S).
- `data_revisions` enforces:
  - status/reviewer/reviewedAt/rejectionReason consistency;
  - immutable identity fields (`id`, and `gpuSpecs.hardwareId`);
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
- Verify constraints in a rolled-back transaction: `bun run db:verify`.

`bun run db:verify` inserts fixture rows inside a transaction, checks constraint
failures for invalid data, and rolls back so no fixture data persists.

## Published data integrity

- `CatalogService.publishRecord` requires all required fields of an entity to have
  verified active revision heads, then updates the target table atomically.
- Review decisions are terminal; conflicting review attempts return `409`.
- Source snapshots are immutable; reusing a source ID with different snapshot values
  returns `409 SOURCE_CONFLICT`.
- Published catalog updates bump the cache generation and trigger search/semantic sync
  hooks when configured.
- `GET /api/v1/catalog/quality` and `bun run data:audit -- --strict` report completeness,
  provenance coverage, freshness, and derived-index consistency.

## Backups and restore

PostgreSQL is the only authoritative store. Valkey, Meilisearch, and semantic vector
rows are derived and rebuilt from PostgreSQL. See
`docs/operations/backup-restore.md`.
