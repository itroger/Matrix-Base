# AI Architecture

Matrix-Base treats AI inference and neural embeddings as external capabilities provided
exclusively by the Matrix-Agent gateway.

## Boundary

```text
Matrix-Base Web
  AssistantPanel / AssistantDrawer
        │ POST /api/v1/assistant/stream (SSE) or /api/v1/assistant
        ▼
Matrix-Base API
  AssistantService / RAG / Citation Validation
        │ POST /v1/responses (stream: true|false)
        │ POST /v1/embeddings
        ▼
MatrixAgentClient (native fetch + Zod + SSE)
        │
        ▼
Matrix-Agent Gateway
  Model Routing / Responses / Embeddings / Providers
```

## Components

- `AssistantService` (`apps/api/src/services/assistant-service.ts`):
  - grounded retrieval from verified published catalog records;
  - multi-turn history trimming and context retrieval;
  - citation validation (`validateAssistantCitations`) with fail-closed behavior;
  - synchronous answers and incremental SSE responses;
  - token usage, estimated cost, and latency metric logging.
- `MatrixAgentClient` (`apps/api/src/services/matrix-agent-client.ts`):
  - typed `/health/ready`, `/v1/models`, `/v1/responses`, `/v1/embeddings` calls;
  - Zod validation of requests/responses and SSE events;
  - timeouts, abort signals, request ID propagation, retryability classification, and
    error mapping to `ServiceError`.
- `EmbeddingService`:
  - `matrix-agent` provider for production neural embeddings;
  - deterministic `local` hashing provider for offline development and tests.
- `ai-config.ts`: runtime model output cap, token pricing, and assistant rate-limit
  configuration; no provider SDK configuration.
- `ai-evaluation.ts` / `evaluate-ai.ts`: golden dataset evaluation, metrics, strict
  production gates, and gateway/model capability checks.

## Configuration

- Chat: `MATRIX_AGENT_URL`, `MATRIX_AGENT_TOKEN`, `AI_MODEL` in `provider:model` form,
  optional `AI_ASSISTANT_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`.
- Embeddings: `EMBEDDING_PROVIDER=local|matrix-agent`, optional `AI_EMBEDDING_MODEL`.
- Cost reporting: `AI_INPUT_COST_PER_1M_TOKENS`, `AI_OUTPUT_COST_PER_1M_TOKENS`.
- Rate limiting: `RATE_LIMIT_ASSISTANT_MAX`.

If the gateway is not configured, `/api/v1/assistant` and `/api/v1/assistant/stream`
return `503 AI_UNAVAILABLE`. If an upstream call fails or violates the contract, the
client maps it to stable API error codes without exposing provider internals.

## Dependencies

The repository intentionally contains no model-provider SDK dependencies. The boundary
test `apps/api/src/services/ai-boundary.test.ts` enforces that runtime code and
manifests do not import or depend on direct AI SDKs or read legacy provider-key
environment variables.

## Constraints

- Only verified published records may be used as assistant context.
- Answers without valid in-range citations fail closed.
- Multi-turn history is bounded (last 10 messages, 12,000 characters total).
- Streaming responses are cancellable and isolated per request.
- Assistant endpoints are rate limited independently.
