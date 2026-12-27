# M18 — Matrix-Agent 深度集成

> 优先级：P0  
> 目标：使 **Matrix-Agent** 成为 **Matrix-Base** 唯一的正式 AI 推理与向量入口，建立跨仓库接口契约测试，并完成真实本地 MLX 模型联调。

## 1. 架构边界与清理审计

### 1.1 Matrix-Base 依赖与旧环境变量清理

- 通过自动化架构边界测试 `apps/api/src/services/ai-boundary.test.ts` 校验所有 workspace `package.json`、`bun.lock` 及 `apps/`、`packages/` 运行时源码：
  - **禁止直接依赖**：`ai`、`@ai-sdk/*`、`@earendil-works/pi-ai`、`@earendil-works/pi-agent-core`、`openai`、`@anthropic-ai/sdk`、`@google/genai`、`@google/generative-ai`。
  - **禁止读取废弃变量**：`OPENAI_API_KEY`、`OPENAI_BASE_URL`、`ANTHROPIC_API_KEY`、`GEMINI_API_KEY`、`GOOGLE_GENERATIVE_AI_API_KEY`、`AI_API_KEY`、`AI_EMBEDDING_API_KEY`、`AI_PROVIDER`、`AI_BASE_URL`。
- 在 `apps/api/src/services/ai-config.ts` 中导出 `MATRIX_BASE_DEPRECATED_ENV_VARS`、`DEPRECATED_AI_ENV_VARS` 与 `findDeprecatedAiEnvVars()`；`bun run ai:evaluate` 在检测到废弃环境变量时会输出告警，并在 `--strict` 模式下失败。
- 清理残余表述：
  - `apps/api/src/services/assistant-service.ts`：未配置提示改为引导 `MATRIX_AGENT_URL`、`MATRIX_AGENT_TOKEN` 与 `AI_MODEL`。
  - `apps/api/src/evaluate-ai.ts`：跳过原因改为说明 Matrix-Agent 网关或 `AI_MODEL` 未配置。
  - `docs/operations.md`：同步移除“assistant API key”旧描述。

## 2. Matrix-Agent Gateway 增强

仓库：`/Users/itroger/Documents/GitHub/Matrix-Agent`

| 文件                                                  | 变更内容                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/agent/src/gateway/auth.ts`                      | 新增 `resolveRequestId()`，校验合法 `X-Request-Id`（`[a-zA-Z0-9._-]{1,128}`），非法或缺省时生成 UUID。                                                                                                                                                                    |
| `apps/agent/src/gateway/routes.ts`                    | 为所有 `/v1/*` 响应（含 401、413、503 与 SSE）统一写入 `X-Request-Id` 响应头及错误体 `requestId`；`GET /v1/models` 返回 `requestId` 与结构化 chat `capabilities`。                                                                                                        |
| `apps/agent/src/gateway/inference.ts`                 | `GatewayResponseResult`、`PreparedGatewayRequest` 与 SSE 事件（`response.created`、`response.completed`、`response.error`）均携带 `requestId`。                                                                                                                           |
| `apps/agent/src/gateway/embeddings.ts`                | 新增 `EmbeddingUsage`、`EmbeddingModelCapabilities` 与上限常量；`EmbeddingResponse` 统一返回 `requestId` 与 `{ inputTokens, outputTokens: 0, totalTokens }`；OpenAI 兼容上游解析 `usage.prompt_tokens`/`total_tokens`；`listModels()` 返回完整 embedding `capabilities`。 |
| `apps/agent/test/architecture.test.ts`                | 使用 `Bun.build` 校验网关入口产物不包含 `@earendil-works/pi-agent-core`、`personal/`、`runtime/chat`、`runtime/context`、`infrastructure/storage`、`identity.md`、`tool_policies`、`memories`。                                                                           |
| `apps/agent/test/gateway.test.ts`                     | 覆盖 `X-Request-Id` 透传/回退、`capabilities`、Embedding `usage`、禁止字段（`tools`、`memory`、`conversationId`）拒绝与 `identity.md` 隔离。                                                                                                                              |
| `apps/agent/test/helpers/gateway-contract-harness.ts` | 新增跨仓库契约测试 Harness，在独立临时 `MATRIX_HOME`（含诱饵 `identity.md`）上启动启用/禁用两个回环 `runApp()` 实例，不触碰个人目录或数据库。                                                                                                                             |
| `README.md`、`docs/architecture.md`                   | 同步网关 `requestId`、模型 `capabilities` 与统一 `usage` 契约说明。                                                                                                                                                                                                       |

## 3. Matrix-Base Client 与链路增强

仓库：`/Users/itroger/Documents/GitHub/Matrix-Base`

- **`apps/api/src/services/matrix-agent-client.ts`**：
  - 新增 `MatrixAgentErrorCode`、`RETRYABLE_MATRIX_AGENT_ERROR_CODES`，`MatrixAgentError` 增加 `requestId` 与 `retryable`。
  - 扩展 Zod Schema：`MatrixAgentChatCapabilitiesSchema`、`MatrixAgentEmbeddingCapabilitiesSchema`、`MatrixAgentModelSchema`、`requestId` 及 embedding `usage`（向后兼容旧响应）。
  - 使用 `createCombinedSignal` + `classifyTransportError` 在 `fetch` 与 `response.json()` 两个阶段统一区分：调用方取消（`499 REQUEST_ABORTED`，不可重试）、超时（`504 GATEWAY_TIMEOUT`，可重试）与网络不可达（`503 GATEWAY_UNAVAILABLE`，可重试，消息脱敏）。
  - 自动生成或透传 `X-Request-Id`，并从响应 JSON 或响应头回读。
  - 新增 `checkHealth()`（永不抛错的就绪/禁用/离线状态检测）、`checkModel()`（可用性与 `streaming`/`systemPrompt`/`maxOutputTokens`/`dimensions` 能力校验）及 `assertModelAvailable()`。
  - 新增 `mapMatrixAgentErrorToServiceError(error, scope)` 统一错误码映射：

| 上游 / 传输错误                 | `assistant` 映射             | `semantic` 映射                              |
| ------------------------------- | ---------------------------- | -------------------------------------------- |
| `GATEWAY_TIMEOUT`               | `504 AI_TIMEOUT`             | `503 SEMANTIC_UNAVAILABLE`（降级关键词搜索） |
| `REQUEST_ABORTED` / `CANCELLED` | `499 REQUEST_ABORTED`        | `499 REQUEST_ABORTED`                        |
| `CONTEXT_LIMIT`                 | `400 AI_CONTEXT_LIMIT`       | `503 SEMANTIC_UNAVAILABLE`                   |
| 其他网关/鉴权/模型/网络错误     | `503 AI_UNAVAILABLE`（脱敏） | `503 SEMANTIC_UNAVAILABLE`（降级关键词搜索） |

- **健康检查与全链路透传**：
  - `apps/api/src/errors.ts`：`HttpErrorStatus` 增加 `499`。
  - `apps/api/src/services/health-service.ts` 与 `apps/api/src/index.ts`：新增并接入 `createMatrixAgentHealthProbe()`。
  - `apps/api/src/app.ts`：维护请求级 `requestId` 与 `AbortController`（绑定客户端断开与请求超时），透传给 `POST /api/v1/assistant` 与 `GET /api/v1/search/semantic`。
  - `apps/api/src/services/embedding-service.ts`、`semantic-service.ts`、`assistant-service.ts`：透传 `signal` 与 `requestId`，结构化 `assistant_token_usage` 日志输出 `requestId`。
  - `apps/api/src/evaluate-ai.ts` 与 `ai-evaluation.ts`：增加废弃变量检查、Gateway 健康检查及 chat/embedding 模型能力预检。
  - `apps/api/src/verify-m14.ts`：增加 `createMatrixAgentHealthProbe()` 的 `ok` 与 `degraded` 校验。
  - `packages/schemas/src/openapi.ts` 与 `openapi.json`：为 `/api/v1/assistant` 补充 `504` 超时响应，并重新生成 Orval 客户端。

## 4. 契约测试与交付脚本

1. **CI 内建自包含契约测试**：`apps/api/src/services/matrix-agent-contract.test.ts`（随 `bun run test` 执行，不依赖外部仓库）。
2. **跨仓库 / 实网契约校验脚本**：`apps/api/src/verify-gateway-contract.ts`（根脚本 `bun run gateway:verify`）：
   - `bun run gateway:verify -- --cross-repo`：启动 Matrix-Agent 仓内 `gateway-contract-harness.ts`，通过真实回环 HTTP 验证全部 8 项 API 验收标准。
   - `bun run gateway:verify -- --url <origin> --token <token> [--chat-model provider:model] [--embedding-model provider:model] [--require-live-models]`：对运行中的真实 Matrix-Agent 网关执行契约与模型联调验收。

## 5. 验收标准核验

### 5.1 API 验收标准

| 接口 / 场景           | 验收内容                                                                                                                                             | 状态 | 验证层级                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------- |
| `GET /health/ready`   | 正确返回 `{ ok, gatewayEnabled }`，失锁返回 `503 host_lost`                                                                                          | 通过 | 单元测试 + 跨仓库契约 + 真实本地模型（3.58ms）                                     |
| `GET /v1/models`      | 返回白名单允许模型与结构化 `capabilities`，排除 `openai-codex`                                                                                       | 通过 | 单元测试 + 跨仓库契约 + 真实本地模型（5 models）                                   |
| `POST /v1/responses`  | 正常生成带 `[1]` 引用文本并返回 `requestId` 与 Token `usage`                                                                                         | 通过 | 单元测试 + 跨仓库契约 + 真实本地模型（251 tokens）                                 |
| `POST /v1/embeddings` | 返回 768 维非零有限向量、`normalized`、`requestId` 与 `usage`                                                                                        | 通过 | 单元测试 + 跨仓库契约 + 真实本地模型（768 dims, normalized=true, usageTotal=14）   |
| 错误 Token            | 错误 Token 与个人 `MATRIX_API_TOKEN` 访问 `/v1/*` 均返回 `401 UNAUTHORIZED`                                                                          | 通过 | 单元测试 + 跨仓库契约 + 真实本地模型（`personal_on_v1=401`, `gateway_on_api=401`） |
| 未配置 Gateway        | `/health/ready` 返回 `gatewayEnabled: false`，`/v1/*` 返回 `404`                                                                                     | 通过 | 单元测试 + 跨仓库契约                                                              |
| 不支持的模型          | `openai-codex` 返回 `403 PROVIDER_FORBIDDEN`；不支持的 provider/模型返回 `400`/`404`；能力不符返回 `422 CAPABILITY_UNSUPPORTED`                      | 通过 | 单元测试 + 跨仓库契约 + 真实本地模型                                               |
| Gateway 离线          | Matrix-Base `GET /api/v1/status` 返回 `degraded`，目录与关键词搜索返回 `200`，助手返回 `503 AI_UNAVAILABLE`，语义搜索返回 `503 SEMANTIC_UNAVAILABLE` | 通过 | 单元测试 + 跨仓库契约 + 真实本地联调                                               |

### 5.2 架构验收标准

| 验收项                                                            | 状态 | 证据                                                                                           |
| ----------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------- |
| Matrix-Base 不直接依赖 `ai`、`@ai-sdk/openai`、Pi AI 或供应商 SDK | 通过 | `ai-boundary.test.ts` 校验全部 `package.json`、`bun.lock` 与源码                               |
| Matrix-Base 不保存模型供应商凭据                                  | 通过 | `ai-boundary.test.ts` + `ai-config.ts` 废弃变量检测                                            |
| 全部正式 LLM 和 Embedding 请求经过 Matrix-Agent                   | 通过 | `assistant-service.ts`、`embedding-service.ts` 统一经 `createMatrixAgentClient()` 调用 `/v1/*` |
| Matrix-Agent 不向业务请求注入个人记忆                             | 通过 | `architecture.test.ts` 打包边界校验 + 诱饵 `identity.md` 隔离测试（模拟与真实本地模型）        |
| 不使用个人助手订阅凭据处理 Gateway 请求                           | 通过 | 网关排除 `openai-codex`，显式调用返回 `403 PROVIDER_FORBIDDEN`                                 |
| Gateway 不可用时，普通目录和关键词搜索正常工作                    | 通过 | `matrix-agent-contract.test.ts` 与 `gateway:verify` 验证 `200`                                 |
| 两个项目至少完成一次真实本地模型联调                              | 通过 | 见第 6 节                                                                                      |

## 6. 真实本地模型联调记录

- **隔离环境**：临时 `MATRIX_HOME=/tmp/m18-live-agent-home`（写入诱饵 `identity.md`，不触碰 `~/.matrix-core`）+ Compose PostgreSQL 临时空库 `matrix_agent_m18_live` + 临时服务间 Token，未加载任何个人云端凭据；测试结束后已全部停止、删除临时目录并 `DROP DATABASE`。
- **本地模型服务**：`mlx_vlm.server`（`127.0.0.1:18080`）同时原生提供聊天推理与向量接口（注：本机 `mlx_embeddings` 0.1.0 暂不支持 `embedding_gemma2` 架构，因此直接使用 `mlx_vlm.server` 原生 `/v1/embeddings`）。
- **观察项**：当 `MATRIX_MLX_BASE_URL` 与 `MATRIX_EMBEDDING_BASE_URL` 指向同一个 `mlx_vlm.server` 实例时，因上游 `/v1/models` 未携带模态标签，已加载模型会同时出现在 `mlx-vlm` 与 `local-embedding` 列表中，生产环境建议拆分推理与向量端口或按配置白名单指定模型。
- **实测结果**（`bun run gateway:verify -- --url http://127.0.0.1:18787 --token <REDACTED> --chat-model mlx-vlm:mlx-community/gemma-4-26b-a4b-it-4bit --embedding-model local-embedding:mlx-community/embeddinggemma-2-8bit --require-live-models`，耗时 30s）：
  - `GET /health/ready` → `enabled`, `latency=3.58ms`
  - `GET /v1/models` → `5 models`, `X-Request-Id` 原样透传，均含结构化 `capabilities`
  - `personal_on_v1=401`、`gateway_on_api=401`（双向令牌隔离生效）
  - `openai-codex` → `403 PROVIDER_FORBIDDEN`；不支持的 provider/模型 → 明确错误码 + `requestId`
  - `POST /v1/responses` + `AssistantService`（`mlx-vlm:mlx-community/gemma-4-26b-a4b-it-4bit`）→ 带 `[1]` 引用回答，`totalTokens=251`，未泄露诱饵 `identity.md`
  - `POST /v1/embeddings`（`local-embedding:mlx-community/embeddinggemma-2-8bit`）→ `dims=768`, `normalized=true`, `usageTotal=14`
  - Gateway 离线降级 → `status=degraded`, 目录与关键词搜索 `200`, 助手 `503 AI_UNAVAILABLE`

## 7. 交付物清单

- **Matrix-Agent**：Gateway `requestId` / `usage` / `capabilities` 增强、隔离边界测试与 `gateway-contract-harness.ts`。
- **Matrix-Base**：升级后的 `matrix-agent-client.ts`、`ai-boundary.test.ts`、`matrix-agent-contract.test.ts`、`verify-gateway-contract.ts`（`bun run gateway:verify`）、同步后的 `openapi.json` 与本文档 `docs/phase-7-m18.md`。
