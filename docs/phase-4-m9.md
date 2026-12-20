# Phase 4 · M9: Technical Content Domains (MDX), Internationalization, Themes and Query Integration

M9 extends MatrixBase from catalog records into reviewed editorial content and upgrades the Web application shell with the remaining approved presentation libraries. Content is still governed by the same field-level evidence, review, and atomic publication workflow; no synthetic or unverified content is seeded.

## Implemented capabilities

1. **Content domain contracts & storage** ([packages/schemas/src/domain.ts](../packages/schemas/src/domain.ts), [packages/database/src/schema.ts](../packages/database/src/schema.ts))
   - Added strict Zod contracts for `Technology` (`name`, `slug`, `category`, `summary`), `Article` (`title`, `slug`, `summary`, MDX `body`, `author`, `publishedOn`, optional `technologyId`), and `MarketObservation` (`title`, `slug`, `topic`, `summary`, MDX `body`, `analyst`, `observedOn`).
   - Extended `domain_entity` and `DataRevision` validation with `technology`, `article`, and `marketObservation` targets so content fields are submitted, verified/rejected, superseded, and published through the existing workflow.
   - Added `technologies`, `articles` (FK to `technologies` with `onDelete: restrict`), and `market_observations` tables with non-empty text, slug-format, index, and relationship constraints.
   - Generated and applied SQL migration `packages/database/drizzle/0002_purple_silver_surfer.sql`.

2. **Content catalog API & OpenAPI** ([apps/api/src/services/catalog-service.ts](../apps/api/src/services/catalog-service.ts), [apps/api/src/app.ts](../apps/api/src/app.ts), [packages/schemas/src/openapi.ts](../packages/schemas/src/openapi.ts))
   - `GET /api/v1/catalog/technologies` and `GET /api/v1/catalog/technologies/:slug` (technology detail includes linked published articles and field-level provenance).
   - `GET /api/v1/catalog/articles` and `GET /api/v1/catalog/articles/:slug` (detail returns the MDX body, linked technology if present, and provenance).
   - `GET /api/v1/catalog/market-observations` and `GET /api/v1/catalog/market-observations/:slug`.
   - All six routes and response contracts are registered in the OpenAPI 3.1 document and Scalar reference.
   - Catalog cache coverage in Valkey now includes technologies, articles, and market observations.
   - Search contracts/indexer extend to `technology`, `article`, and `marketObservation` with type filtering, derived rebuilds, and incremental sync after publication; search indexing includes reviewed MDX bodies.

3. **MDX rendering & content routes** ([apps/web/components/mdx-content.tsx](../apps/web/components/mdx-content.tsx), [apps/web/app/technologies/page.tsx](../apps/web/app/technologies/page.tsx), [apps/web/app/articles/page.tsx](../apps/web/app/articles/page.tsx), [apps/web/app/market-observations/page.tsx](../apps/web/app/market-observations/page.tsx))
   - Integrated `@mdx-js/mdx` with `remark-gfm` for server-rendered MDX bodies from published records, with styled headings, lists, links, code blocks, blockquotes, and GFM tables plus a safe fallback if an MDX body cannot be compiled.
   - Replaced the `/technologies` placeholder with live list/detail pages, linked articles, empty/unavailable states, and provenance panels.
   - Added `/articles` and `/articles/[slug]` plus `/market-observations` and `/market-observations/[slug]` with honest empty states and provenance.
   - Home navigation/cards and the search filters now include technologies, articles, and market observations; the old `[section]` placeholder route was removed.
   - Review Workbench entity filters include the three new content entities and truncate long MDX values in diff previews.

4. **Internationalization, themes and client data fetching**
   - **next-intl** cookie-based localization (`NEXT_LOCALE=en|zh`, no URL routing change) configured through `apps/web/i18n/request.ts`, `messages/en.json`, and `messages/zh.json`, with a floating locale switcher. Home, search, and new content surfaces are fully localized; remaining catalog/review copy stays English for now.
   - **next-themes** provider with light/dark/system support, dark design tokens in `globals.css`, and a floating theme toggle.
   - **TanStack Query** provider and migration of browser data fetching in the search workbench (`useQuery` with server-rendered initial results) and review revision queue (`useQuery` with `refetch`) to cached client queries.

## Verification

```sh
bun run check
bun run typecheck
bun run test
bun run build
bun run search:reindex
bun run search:verify
bun run content:verify
```

`bun run content:verify` runs [apps/api/src/verify-m9.ts](../apps/api/src/verify-m9.ts) against the migrated PostgreSQL database, Meilisearch, and (when `VALKEY_URL` is set) Valkey: it publishes a synthetic technology, MDX article, and market observation through the review API, verifies list/detail contracts and provenance, rebuilds and filters the search index, confirms incremental MDX body updates refresh search, checks Valkey content caching, then deletes all synthetic rows and restores the derived index.
