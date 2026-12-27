# Streaming

The assistant supports incremental Server-Sent Events (SSE) from Matrix-Agent through
the Hono API and Next.js proxy to the browser.

## End-to-end flow

```text
Browser (AssistantPanel / AssistantDrawer)
  │ POST /api/v1/assistant/stream (Accept: text/event-stream)
  ▼
Next.js proxy (apps/web/lib/proxy.ts)
  │ ReadableStream passthrough, abort propagation, no buffering
  ▼
Hono API (apps/api/src/app.ts, streamSSE)
  │ per-stream timeout, keepalive, request ID, metrics
  ▼
AssistantService.askStream
  │ retrieval + history trimming + citation validation
  ▼
MatrixAgentClient.streamResponse
  │ UTF-8 streaming parser, event normalization
  ▼
Matrix-Agent POST /v1/responses (stream: true)
```

## API event contract

Defined in `packages/schemas/src/api.ts`:

| Event                        | Purpose                                 | Key fields                                                                                       |
| ---------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `response.created`           | Request created, retrieval completed    | `id`, `requestId`, `model?`, `createdAt`                                                         |
| `citations`                  | Candidate and validated sources         | `requestId`, `citations`, `grounded`, `validated`, `referenced?`                                 |
| `response.output_text.delta` | Incremental answer text                 | `id`, `requestId`, `delta`                                                                       |
| `response.completed`         | Answer finished and citations validated | `id`, `requestId`, `answer`, `citations`, `grounded`, `citationValidation?`, `usage?`, `metrics` |
| `response.failed`            | Failure or citation rejection           | `id?`, `requestId`, `code`, `message`, `retryable`                                               |
| `response.cancelled`         | Client cancellation                     | `id?`, `requestId`, `reason`                                                                     |

`metrics` includes `retrievalMs`, `modelFirstTokenMs?`, `baseFirstDeltaForwardMs?`,
and `totalDurationMs`.

## Behavior

- Candidate citations are emitted before generation and marked `validated: false`.
- After generation, `validateAssistantCitations` runs. Missing or out-of-range markers
  emit `response.failed` with `AI_CITATIONS_INVALID`; partial output is not presented as
  verified.
- Validated answers emit `citations` with `validated: true` and then
  `response.completed`.
- Each stream has an independent AbortController, timeout (`AI_ASSISTANT_TIMEOUT_MS`,
  default 180s for streams), and a 15-second `: keepalive` heartbeat.
- Client disconnect aborts upstream generation and cleans up the iterator.
- Streaming UTF-8 decoding handles multi-byte Chinese characters split across chunks and
  both CRLF/LF SSE framing.
- The Hono API sets `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`,
  and `X-Accel-Buffering: no`.

## Client

`apps/web/lib/assistant-stream.ts` parses SSE and emits typed events; it supports abort
signals and error codes. `apps/web/lib/use-assistant-chat.ts` manages conversation state,
stop/regenerate, copy, and multi-turn history forwarding (only history before the
regenerated turn).

## Shared SSE parser

SSE framing, CRLF/CR/LF line endings, multi-line `data`, UTF-8 decoding across chunks,
and bounded buffering live in `@matrix-base/schemas/sse` (`SseParser`,
`SseStreamDecoder`). The API gateway client and Web assistant client both reuse it while
keeping their own event schemas, cancellation, timeout, and error mapping.

## Verification

- `bun run test` covers streaming client parsing, assistant service behavior, API SSE
  handling, and UI components.
- `bun run verify stream` measures end-to-end timeout/cancellation/metrics behavior over
  controlled loopback streams.
- `bun run e2e` covers streamed Markdown, KaTeX, Mermaid, citations, stop, regenerate,
  multi-turn history, and fail-closed outages in Chromium.
