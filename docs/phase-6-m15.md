# Phase 6 · M15: Side-by-Side Catalog Comparison Workspace

M15 adds a reader-facing comparison workspace for verified hardware GPUs and AI models. Readers select up to three published records, compare normalized specifications side by side with explicit difference highlighting, and share or export the comparison without any invented data.

## Implemented capabilities

1. **Comparison workspace** ([apps/web/app/compare/page.tsx](../apps/web/app/compare/page.tsx), [apps/web/components/compare-workbench.tsx](../apps/web/components/compare-workbench.tsx))
   - Server page loads published GPU and AI model catalogs with the existing `fetchCatalogGpus` / `fetchCatalogModels` SSR helpers and handles honest unavailable/empty states per catalog and for the page overall.
   - Client workbench provides two accessible sections (`Hardware comparison`, `AI model comparison`), each with checkbox selection limited to three records. Checkboxes are disabled at the limit with an explicit notice, selected records show a remove button, and each section supports clearing the selection.
   - Comparison matrix renders one column per selected record with links back to the detail page and subtitle context (manufacturer/architecture or developer). Rows where selected records have different values are highlighted and labelled `Differs`; missing values render as the localized `Not published` placeholder rather than zero or fabricated text.
   - Hardware rows cover manufacturer, architecture, kind, released date, memory capacity, memory type, bus width, bandwidth, base/boost clocks, board power, and shader cores.
   - AI model rows cover developer, published variant count, largest parameters, weight precisions, largest context window, and per-variant details, aggregated honestly from published variants via `summarizeModel`.
   - Comparison selections are URL-synced through nuqs (`?gpus=a,b&models=x,y`), so comparisons are shareable and survive reloads. A client-side `Download CSV` action exports the currently selected matrix with RFC-style CSV escaping.

2. **Pure comparison helpers** ([apps/web/lib/compare.ts](../apps/web/lib/compare.ts))
   - `parseCompareSlugs` / `serializeCompareSlugs` validate slug format, deduplicate, and cap at three entries.
   - `toggleCompareSlug`, `valuesDiffer`, `summarizeModel`, `toComparisonCsv`, `gpusFromSlugs`, and `modelsFromSlugs` are pure and unit-tested.

3. **Navigation, localization and accessibility**
   - Homepage navigation and the hardware/models catalog headers link to `/compare`.
   - All new strings are provided in both `en` and `zh` dictionaries under the `Compare` namespace plus `Nav.compare`, `Hardware.compareLink`, and `Models.compareLink`.
   - Sections use `aria-labelledby`, tables have scoped row/column headers, remove/selection controls have accessible names, and the page uses the shared `#main-content` landmark.

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run ingestion:test
bun run build
bun run size:check
bunx playwright test
```

Unit tests (API 41 + Web 12) cover comparison parsing, toggle limits, difference detection, model summarization, and CSV escaping. Playwright E2E adds a comparison flow covering navigation, URL-synced selection, diff highlighting, reload persistence, clearing, model comparison and CSV action, plus Chinese localization on `/compare`; all 5 E2E tests pass and the production build stays within size budgets.
