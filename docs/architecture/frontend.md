# Frontend

`apps/web` is a Next.js 16 App Router application using React 19, Tailwind CSS 4,
next-intl, next-themes, TanStack Table, and nuqs.

## Routes

- `/` — hub linking AI model topics and hardware brand hubs.
- `/hardware` — hardware brand overview.
- `/hardware/[slug]` — published GPU/CPU detail pages.
- `/hardware/{nvidia,amd,intel,apple,asus}` and nested topic pages — brand and category
  hubs backed only by published API records; empty topics render explicit empty states.
- `/hardware/asus/[slug]` — ASUS motherboard detail pages rendered from published
  `motherboardSpecs` records.
- `/hardware/motherboards/[slug]` — generic motherboard detail route for any
  manufacturer's published motherboard records.
- `/models` and `/models/[slug]` — AI model topic hubs and published model detail views.
- `/technologies` and `/technologies/[slug]` — published technology catalog.
- `/news` and `/news/[slug]` — published market observations rendered from
  MDX-safe Markdown.
- `/apps` — application hub page.
- `/assistant` — full-page grounded assistant.

## Data fetching and proxies

Server components call the API through helpers in `apps/web/lib/api.ts`, which wrap the
Orval-generated typed client (`apps/web/lib/generated/api.ts`) and validate responses
with shared Zod schemas. The shared mutator (`api-mutator.ts`) routes SSR requests to
`API_BASE_URL` (default `http://127.0.0.1:3080`) and browser requests to same-origin
proxy URLs, with unified timeouts, cancellation, and error mapping. Taxonomies,
manufacturer/developer aliases, logos, chat links, navigation, and translations are
display configuration only; there is no static business database in the Web app.

Same-origin browser traffic is handled by Next Route Handlers:

- `app/api/v1/[...path]/route.ts` — forwards API requests to `API_BASE_URL`, preserves
  `x-request-id` and trace headers, propagates cancellation, and passes through SSE
  streams without buffering.
- `app/api/auth/[...all]/route.ts` — forwards Better Auth requests to the API.

The proxy implementation lives in `apps/web/lib/proxy.ts` and adds structured JSON
logging from `apps/web/lib/logger.ts`. `AI_ASSISTANT_TIMEOUT_MS` controls the proxy
timeout for assistant stream requests.

## Assistant UI

- `AssistantPanel` and `AssistantDrawer` host the chat experience.
- `AssistantComposer` provides question input, loading state, and Stop control.
- `AssistantMessageList` renders answers, citations, copy, regenerate, and new-chat
  actions.
- `AssistantMarkdown` renders streamed Markdown with Streamdown, CJK support, KaTeX
  math, GFM tables, and Mermaid diagrams.
- `use-assistant-chat.ts` and `assistant-stream.ts` consume the SSE contract from
  `POST /api/v1/assistant/stream` using the shared `SseStreamDecoder` from
  `@matrix-base/schemas/sse`, with abort support and fail-closed error states.

The UI is localized in English and Chinese via `next-intl` message files in
`apps/web/messages`. Theme switching uses `next-themes`. Hardware and model catalogs
share table rendering, sorting state parsing, and `nuqs` URL synchronization from
`components/catalog-table.tsx`, while keeping domain-specific columns and filters in
their own components. Hardware topic pages filter published records by structured
`hardware.productFamily` metadata, not product-name matching. `next.config.ts` adds
security headers and disables `X-Powered-By`.

## Environment

- `API_BASE_URL` — API origin used by server components and proxies.
- `AI_ASSISTANT_TIMEOUT_MS` — optional assistant proxy timeout override.

## Build and verification

- `bun --filter @matrix-base/web typecheck` — Next typegen + TypeScript.
- `bun --filter @matrix-base/web build` — production Next.js build (default Turbopack builder).
- `bun run test` — runs component and library tests in Bun with happy-dom and MSW.
- `bun run e2e` — Playwright suite covering catalog browsing, assistant streaming and
  fail-closed behavior, theme/locale switching, and mobile layout.
