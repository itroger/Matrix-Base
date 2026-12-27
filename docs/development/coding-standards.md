# Coding Standards

## Language and style

- TypeScript strict mode across apps and packages, including `@matrix-base/ingestion`.
- Biome handles formatting and linting (`bun run check`, `bun run format`).
- Prefer explicit types at module boundaries and Zod schemas for external input/output.
- Keep imports organized and avoid unused code, exports, files, or dependencies.
- Use `ServiceError` with stable error codes for API-facing errors.

## Workspace structure

- Shared contracts belong in `packages/schemas`; shared data access/schema in
  `packages/database`; manifest parsing and revision building in
  `packages/ingestion`; shared UI primitives in `packages/ui`.
- Application-specific code stays inside its app (`apps/api`, `apps/web`).
- New database changes require a Drizzle migration (`db:generate`) and constraint
  coverage in `db:verify` / schema tests.
- New or changed API routes require OpenAPI updates and regenerated clients
  (`bun run api:generate`, `bun run api:check`).

## Data and provenance

- Published catalog fields must be backed by verified revisions; do not write catalog
  tables directly from scripts or UI.
- The Web app must not contain static business databases, virtual `seed-*` IDs, or
  fallback facts; unknown fields stay absent and render as not published.
- Source snapshots are immutable. Create a new source ID for changed retrieval metadata.
- Preserve raw values/units alongside normalized values.
- Omitted optional specifications stay absent; do not substitute zero or fabricated data.
- Keep ingestion deterministic and idempotent via stable identifiers.

## AI boundary

- All model inference and neural embeddings go through `MatrixAgentClient` to
  Matrix-Agent.
- Never add provider SDK dependencies or read provider API keys in this repository.
- Assistant answers must be grounded in verified published records and validated with
  in-range `[n]` citations; fail closed on invalid citations, outages, or timeouts.
- Keep the AI boundary test passing when adding dependencies or configuration.

## Streaming and HTTP

- Validate request bodies and query parameters with shared Zod schemas.
- Preserve request IDs and propagate abort signals through upstream calls.
- Keep SSE responses unbuffered, cancellable, and UTF-8 safe across chunk boundaries;
  reuse the shared `@matrix-base/schemas/sse` parser instead of writing a new framing
  parser.
- Return consistent error envelopes: `{ error: { code, message, details? } }`.

## Security and operations

- Do not commit `.env` files or secrets; only template files are tracked.
- Fail closed for missing auth secrets, write credentials, and AI configuration.
- Keep rate limits and security headers in place for new routes.
- Update current documentation in `docs/` when behavior, commands, schema, or
  configuration changes; documentation describes the current system only.
