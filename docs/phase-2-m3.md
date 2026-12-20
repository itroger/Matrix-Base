# Phase 2 · M3 review workflow, atomic publication and OpenAPI

M3 implements the Hono API service layer on top of the [M2 PostgreSQL schema](phase-2-m2.md) and [M1 domain contracts](phase-2-m1.md). No unverified or synthetic catalog records are seeded.

## Implemented capabilities

1. **Shared API contracts & OpenAPI 3.1** ([packages/schemas/src/api.ts](../packages/schemas/src/api.ts), [packages/schemas/src/openapi.ts](../packages/schemas/src/openapi.ts))
   - `CreateRevisionRequest` strictly excludes `status` and `review` so clients can never submit pre-verified revisions.
   - `ReviewDecisionRequest` strictly excludes `reviewerId` and timestamp fields so reviewer attribution and UTC timestamps are always assigned server-side.
   - `GET /api/v1/openapi.json` serves an OpenAPI 3.1.0 document generated directly from the shared Zod v4 contracts via `z.toJSONSchema()`.
2. **Fail-closed reviewer authorization** ([apps/api/src/auth.ts](../apps/api/src/auth.ts))
   - Bearer token resolver (`REVIEWER_TOKENS` env JSON map, fail-closed when unset) separates `submitter` (may submit pending revisions) from `reviewer` / `admin` (may verify, reject, and publish).
   - Ready to swap for Better Auth in a later phase without changing route or service contracts.
3. **Domain revision, review & atomic publication service** ([apps/api/src/services/catalog-service.ts](../apps/api/src/services/catalog-service.ts))
   - **Pending-by-default submission (`POST /api/v1/revisions`)**: freezes source snapshots by `source.id` (rejecting conflicting mutations with `409 SOURCE_CONFLICT`), preserves conflicting evidence as separate `pending` revisions, and validates predecessor target matching.
   - **Serialized terminal review (`POST /api/v1/revisions/:id/review`)**: acquires a transaction-scoped PostgreSQL advisory lock per `(entity, recordId, field)`, rejects non-pending revisions (`409 TERMINAL_STATUS`), enforces UTC chronology against `source.retrievedAt` (`409 CHRONOLOGY_ERROR`), and rejects stale or mismatched `supersedesId` values (`409 STALE_PREDECESSOR`).
   - **Atomic publication (`POST /api/v1/publish`)**: locks `(entity, recordId)`, resolves the tip of every verified field chain, validates the assembled record against the entity's strict Zod contract (`422 INCOMPLETE_EVIDENCE` if any required field is unverified or invalid), and atomically upserts into the authoritative domain table while returning field-level `provenance` revision IDs.
   - **Read endpoints**: `GET /api/v1/revisions`, `GET /api/v1/revisions/:id`, `GET /api/v1/catalog/gpus`, and `GET /api/v1/catalog/gpus/:slug` (returns honest empty list `[]` until verified records are published).

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run build
bun run api:verify
```

`bun run api:verify` runs [apps/api/src/verify-m3.ts](../apps/api/src/verify-m3.ts) against the migrated local PostgreSQL database, exercising incomplete-evidence rejection, terminal decision enforcement, conflicting pending revisions, stale-predecessor rejection, atomic GPU publication and update, and provenance queries, then deletes all synthetic test rows so the catalog remains empty.
