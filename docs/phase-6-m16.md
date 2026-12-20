# Phase 6 · M16: Multi-Domain Editorial Submission Workbench

M16 generalizes the `/submit` workbench from article-only drafts to the three reviewed MDX content domains: articles, technologies, and market observations. Submitters can choose the content type, enter only the fields valid for that entity, attach frozen source evidence, and create pending field revisions that still require reviewer verification and publication.

## Implemented capabilities

1. **Entity-aware submission workbench** ([apps/web/components/submission-workbench.tsx](../apps/web/components/submission-workbench.tsx))
   - Signed-in submitters choose between **Article**, **Technology**, and **Market observation** using an accessible pressed-button fieldset with entity-specific descriptions.
   - Each entity renders only its valid domain fields and resets the form cleanly when switching type:
     - Article: `title`, `slug`, `summary`, `body`, `author`, `publishedOn`, optional `technologyId` UUID validated client-side.
     - Technology: `name`, `slug`, `category`, `summary`.
     - Market observation: `title`, `slug`, `topic`, `summary`, `body`, `analyst`, `observedOn`.
   - All entities retain TanStack Form validation, the shared frozen `DataSource` snapshot (kind, publisher, URL, locator, retrieval timestamp), durable single-request pending revision submission through the Orval-generated `postApiV1Submissions` client, localized failure messages, and the success state with record ID/count plus links to the Review Workbench.
   - **Atomic batch submission / P0 fix**: the workbench no longer loops over per-field `POST /api/v1/revisions` calls. It freezes one attempt (idempotency key + source ID + retrieval timestamp) per identical draft payload; retrying an unchanged draft after a network failure reuses that key while editing the draft allocates a new attempt.
   - No draft is auto-verified or auto-published; every field remains a pending revision for review.
   - All new surfaces are localized in `en` and `zh` under the `Submit` namespace.

2. **Server-side batch submission endpoint** ([apps/api/src/services/submission-service.ts](../apps/api/src/services/submission-service.ts), [packages/database/src/schema.ts](../packages/database/src/schema.ts))
   - Added `POST /api/v1/submissions` with `CreateSubmissionRequest` / `CreateSubmissionResponse` schemas registered in OpenAPI 3.1 and the generated Orval client (`postApiV1Submissions`).
   - The service validates the full payload (mutable domain field, value matching the domain schema, no duplicate fields) before a single PostgreSQL transaction inserts the immutable source snapshot, every pending field revision, and a durable `content_submissions` idempotency record (`0006_amused_iron_fist.sql`). Any DB error rolls back all rows, so no partial drafts persist.
   - Idempotency: requests carry a client-generated `idempotencyKey`. Transactions serialize concurrent retries for the same key with a PostgreSQL advisory lock; an exact replay returns `200` with the same `submissionId`, `recordId`, revision IDs, and `replayed: true` without duplicate rows/audit events, while reusing a key with a different payload returns `409 IDEMPOTENCY_CONFLICT`. First commits return `201` and record a single `submission.create` audit event.
   - Server-generated record/revision IDs remove client-side partial-record identity risk; `bun run submission:verify` proves atomic rollback with an injected mid-transaction failure, replay, conflict detection, concurrent retry serialization, and audit deduplication against real PostgreSQL.

3. **Pure draft builders and tests** ([apps/web/lib/submission.ts](../apps/web/lib/submission.ts))
   - `DRAFT_ENTITIES`, `createEmptyDraftValues`, `buildDraftFieldEntries`, `buildSubmissionFingerprint`, and `resolveSubmissionAttempt` centralize entity-specific field ordering, value trimming, omission of blank optional `technologyId` fields, and idempotency attempt reuse.
   - Unit tests cover empty defaults, article optional technology ID behavior, technology field selection, market observation field selection, and idempotency key/source snapshot reuse on retries.

4. **End-to-end submission verification**
   - New Playwright spec `e2e/submission.spec.ts` signs up a submitter, submits a technology draft and a market observation draft through the real UI, asserts success counts, verifies pending revision fields and shared frozen source snapshots through the API, and cleans up the created revisions/sources/user.
   - Extended `apps/api/src/cleanup-e2e.ts` and `e2e/helpers.ts` to accept multiple `sourceIds` for multi-draft E2E cleanup while preserving the existing `sourceId` contract.

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run build
bun run size:check
bun run api:check
bun run submission:verify
bunx playwright test
```

Unit tests cover the draft builders and batch endpoint auth/validation/status contract; `submission:verify` covers transactional rollback, idempotency replay/conflict/concurrency and audit deduplication against real PostgreSQL; all 6 Playwright E2E tests pass. The production build remains within size budgets.
