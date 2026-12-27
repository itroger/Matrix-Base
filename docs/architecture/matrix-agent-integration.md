# Matrix-Agent Integration

Matrix-Agent is a separate service. Matrix-Base communicates with it over HTTP using
`MatrixAgentClient` (`apps/api/src/services/matrix-agent-client.ts`).

## Gateway endpoints used

| Endpoint         | Method | Purpose                                             |
| ---------------- | ------ | --------------------------------------------------- |
| `/health/ready`  | GET    | Gateway health and `gatewayEnabled` state           |
| `/v1/models`     | GET    | Allowed chat/embedding models and capabilities      |
| `/v1/responses`  | POST   | Chat generation (`stream: false` or `stream: true`) |
| `/v1/embeddings` | POST   | Neural embeddings                                   |

Authentication uses `Authorization: Bearer <MATRIX_AGENT_TOKEN>`. `MATRIX_AGENT_URL` is
the gateway origin without `/v1`.

## Client behavior

- Request IDs: accepts or generates `X-Request-Id` and propagates it to the gateway.
- Validation: Zod schemas validate health, models, responses, embeddings, errors, and
  normalized SSE events.
- Error handling: distinguishes timeout, abort, unavailable, auth, forbidden provider,
  unsupported model/capability, context limit, and invalid response; errors carry
  `requestId` and `retryable`.
- Health probe: `checkHealth()` returns reachable/ok/gatewayEnabled plus latency and
  never throws; `checkModel()` validates model availability, type, and required
  capabilities.
- Embedding dimensions: requested and validated against `SEMANTIC_EMBEDDING_DIMENSIONS`
  (768).

## Configuration

```dotenv
MATRIX_AGENT_URL=http://127.0.0.1:8787
MATRIX_AGENT_TOKEN=<gateway-service-token>
AI_MODEL=mlx-vlm:mlx-community/gemma-4-26b-a4b-it-4bit
EMBEDDING_PROVIDER=matrix-agent
AI_EMBEDDING_MODEL=local-embedding:mlx-community/embeddinggemma-2-8bit
```

Model identifiers use explicit `provider:model` syntax. Use the token issued for the
gateway service, not a personal Matrix-Agent subscription token.

## Failure behavior

- Chat unconfigured or unavailable -> `503 AI_UNAVAILABLE`.
- Chat timeout -> `504 AI_TIMEOUT` (or SSE `response.failed` with `AI_TIMEOUT`).
- Aborted request -> `499 REQUEST_ABORTED` / SSE `response.cancelled`.
- Embedding failure -> `503 SEMANTIC_UNAVAILABLE`; keyword search still works.
- Gateway offline appears as `matrix-agent: unavailable` in `GET /api/v1/status`, with
  overall status `degraded` if required dependencies are healthy.

## Verification

- `bun run gateway:verify -- --cross-repo` — starts Matrix-Agent's contract harness from
  a sibling checkout (`../Matrix-Agent`, or `--matrix-agent-dir`) and verifies the full
  gateway contract plus Matrix-Base client/service integration.
- `bun run gateway:verify -- --url <origin> --token <token> [--chat-model provider:model] [--embedding-model provider:model] [--require-live-models]` — runs the same
  contract suite against a live gateway.
- `apps/api/src/services/matrix-agent-contract.test.ts` runs a self-contained contract
  test during `bun run test` without requiring a live gateway.
- `bun run ai:evaluate -- --strict` requires a healthy gateway and configured live
  models to pass production readiness checks.
