# Phase 6 · M16: Multi-Domain Editorial Submission Workbench

M16 generalizes the `/submit` workbench from article-only drafts to the three reviewed MDX content domains: articles, technologies, and market observations. Submitters can choose the content type, enter only the fields valid for that entity, attach frozen source evidence, and create pending field revisions that still require reviewer verification and publication.

## Implemented capabilities

1. **Entity-aware submission workbench** ([apps/web/components/submission-workbench.tsx](../apps/web/components/submission-workbench.tsx))
   - Signed-in submitters choose between **Article**, **Technology**, and **Market observation** using an accessible pressed-button fieldset with entity-specific descriptions.
   - Each entity renders only its valid domain fields and resets the form cleanly when switching type:
     - Article: `title`, `slug`, `summary`, `body`, `author`, `publishedOn`, optional `technologyId` UUID validated client-side.
     - Technology: `name`, `slug`, `category`, `summary`.
     - Market observation: `title`, `slug`, `topic`, `summary`, `body`, `analyst`, `observedOn`.
   - All entities retain TanStack Form validation, the shared frozen `DataSource` snapshot (kind, publisher, URL, locator, retrieval timestamp), per-field pending revision submission through the Orval-generated `postApiV1Revisions` client, localized field-level failure messages, and the success state with record ID/count plus links to the Review Workbench.
   - No draft is auto-verified or auto-published; every field remains a pending revision for review.
   - All new surfaces are localized in `en` and `zh` under the `Submit` namespace.

2. **Pure draft builders and tests** ([apps/web/lib/submission.ts](../apps/web/lib/submission.ts))
   - `DRAFT_ENTITIES`, `createEmptyDraftValues`, and `buildDraftFieldEntries` centralize entity-specific field ordering, value trimming, and omission of blank optional `technologyId` fields.
   - Unit tests cover empty defaults, article optional technology ID behavior, technology field selection, and market observation field selection.

3. **End-to-end submission verification**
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
bunx playwright test
```

Unit tests (API 41 + Web 16) cover the draft builders, and all 6 Playwright E2E tests pass including the new technology + market observation submission flow. The production build remains within size budgets and the generated OpenAPI client is unchanged.
