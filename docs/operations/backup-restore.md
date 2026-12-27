# Backup and Restore

PostgreSQL is the sole authoritative state store. Valkey, Meilisearch, and the semantic
embedding index in PostgreSQL are optional derived services/state that can be rebuilt.

## Backup

Use a compressed logical PostgreSQL dump:

```sh
docker compose exec -T postgres pg_dump -U matrix-base -Fc matrix-base \
  > backups/matrix-base-$(date -u +%Y%m%dT%H%M%SZ).dump
```

For managed PostgreSQL, use the provider's automated backups/PITR or an equivalent
`pg_dump` schedule. Keep dumps encrypted and access-controlled.

## Restore

1. Restore the dump into a target database:

   ```sh
   pg_restore --dbname "$DATABASE_URL" --no-owner --no-privileges --exit-on-error backup.dump
   ```

2. Re-apply migrations to ensure the schema is current and idempotent:

   ```sh
   bun run db:migrate
   ```

3. Verify storage constraints:

   ```sh
   bun run db:verify
   ```

4. Rebuild derived indexes (Meilisearch only when configured):

   ```sh
   bun run search:reindex
   bun run semantic:reindex
   ```

5. Verify data and index consistency:

   ```sh
   bun run verify data -- --strict
   ```

Local backup files belong under `backups/` (git-ignored). Never commit dumps or
data-only SQL exports.

Valkey can be flushed or left to expire; its cache entries are generation-scoped.
Meilisearch should be reindexed from PostgreSQL. Semantic rows must be regenerated when
the embedding provider/model changes, and `semantic:reindex` protects against overwriting
non-local embeddings with a different configuration unless explicitly forced.

## Automated restore drill

```sh
bun run ops:backup-drill
```

The drill:

1. takes a custom-format `pg_dump`;
2. fingerprints every public table (row count and content digest);
3. creates a temporary restore database and restores the dump;
4. re-applies migrations and `db:verify` in the restored database;
5. compares table fingerprints between source and restore;
6. verifies the pgvector extension is present;
7. drops the temporary database and cleans temporary files.

Run the drill before schema releases and periodically in operations environments.

## Partial data cleanup

Never delete published business rows or verified revision history as routine cleanup.
Only remove explicitly confirmed obsolete test records or derived rows, and rebuild
derived indexes afterward.
