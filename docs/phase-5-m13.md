# Phase 5 · M13: Orval Typed API Client, Complete Bilingual Localization and Live Catalog Overview

M13 closes the remaining client-contract and presentation gaps: browser data access uses an Orval-generated typed client derived from the OpenAPI 3.1 contract with a CI drift check, all previously English-only catalog/review surfaces now support English and Chinese through next-intl, and the homepage shows live published catalog metrics with accessibility improvements.

## Implemented capabilities

1. **Orval generated typed API client + contract drift check**
   - Added `scripts/export-openapi.ts` which writes the live Zod-derived OpenAPI 3.1 document to `openapi.json`.
   - Configured `orval@7.21.0` (`orval.config.ts`) to generate a single typed `fetch` client at `apps/web/lib/generated/api.ts` plus model types under `apps/web/lib/generated/model/`, using a custom `apiClient` mutator (`apps/web/lib/api-mutator.ts`) that keeps same-origin relative URLs, `cache: "no-store"`, structured `ApiClientError` with HTTP status and API error payload.
   - Fixed Zod `toJSONSchema` nested `$defs` references in `packages/schemas/src/openapi.ts` (`stripInternalDefs`) so generated OpenAPI documents are valid for code generators (recursive `z.json()` schemas become permissive inline schemas instead of broken `#/$defs/__schemaN` pointers).
   - Migrated browser data fetching to generated functions across:
     - `SearchWorkbench` keyword/semantic clients (`getApiV1Search`, `getApiV1SearchSemantic`)
     - `RevisionEvidence` (`getApiV1RevisionsIdEvidence`)
     - `RevisionComments` (`getApiV1RevisionsIdComments`, `postApiV1RevisionsIdComments`)
     - `AuditWorkbench` (`getApiV1Audit`)
     - `AssistantPanel` (`postApiV1Assistant`)
     - `SubmissionWorkbench` (`postApiV1Revisions`)
     - `ReviewWorkbench` (`getApiV1Revisions`, `postApiV1RevisionsIdReview`, `postApiV1Publish`)
       (server-side React Server Component fetches in `apps/web/lib/api.ts` remain typed HTTP calls with absolute `API_BASE_URL` and Zod validation).
   - New scripts: `bun run api:generate` regenerates `openapi.json` + client; `bun run api:check` fails if committed artifacts drift. CI `verify` job runs `api:check`.

2. **Complete English/Chinese localization coverage** ([apps/web/messages/en.json](../apps/web/messages/en.json), [apps/web/messages/zh.json](../apps/web/messages/zh.json))
   - Added next-intl message namespaces for every remaining surface: `Metadata`, `NotFound`, `Common`, `Hardware`, `Models`, `Benchmarks`, `Review`, and expanded `Home`.
   - Localized pages and client components:
     - Hardware list/detail, Models list/detail + `ModelsCatalog` (search/filter/sort table, spec labels, provenance, unavailable/empty states)
     - Benchmarks list/detail + `BenchmarkDetailCatalog` + `BenchmarkChart` (scope notice, environment labels, chart title/loading/direction, provenance)
     - Review page + `ReviewWorkbench` (authentication, role promotion notice via rich text, queue status buttons, conflict/feedback messages, column headers, claim/head diff warnings, reject flow, comments/evidence controls, empty/loading states)
     - Revision comments/evidence components and all detail pages' provenance labels (`Common.sourceProvenance`, `raw`, `reference`) and MDX fallback title.
   - Localized root metadata via `generateMetadata`; added localized `app/not-found.tsx`.
   - Formatters (`formatOptional`, `formatParameters`, `formatContextTokens`) accept localized `notPublished` fallbacks while keeping English defaults for existing unit tests.

3. **Live homepage catalog overview & accessibility polish**
   - Homepage now loads published catalog counts for GPUs, AI models, benchmarks, technologies, articles, and market observations in parallel and renders an honest "Published catalog overview" section (per-type counts, unavailable state when the API is down, note that counts reflect verified published records only).
   - Added a localized skip-to-main-content link in the root layout (visible on focus) and `id="main-content"` on every page `<main>` landmark.
   - Playwright E2E extended to verify the live overview heading, `#main-content`, and Chinese localized pages (`/hardware`, `/models`, `/review`) after switching locale.

## Verification

```sh
bun run api:generate
bun run api:check
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run build
bun run size:check
bun run semantic:verify
bunx playwright test
```

All checks pass locally: generated client and `openapi.json` are in sync (`api:check`), Biome/typecheck/unit tests (API 30 + Web 7)/Python ingestion tests pass, production build stays within size budgets, and all 4 Playwright E2E tests pass including the new localized page assertions.
