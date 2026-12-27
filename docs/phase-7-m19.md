# Phase 7 — M19: AI 流式对话与交互优化

**优先级**：P0  
**状态**：已完成并验证

M19 将 Matrix-Base AI 助手从 `stream: false` 的阻塞等待模式升级为端到端无缓冲 SSE 流式链路，覆盖 Matrix-Agent Gateway、Matrix-Agent Client、Hono API、Next.js 同源代理与前端交互组件，并保持严格的引用校验（fail-closed）与模型推理/转发耗时分离统计。

---

## 1. 端到端流式架构

```text
Browser (AssistantPanel / AssistantDrawer)
  │  POST /api/v1/assistant/stream  (Accept: text/event-stream)
  ▼
Next.js 同源代理 (apps/web/lib/proxy.ts, runtime = "nodejs")
  │  零缓冲 ReadableStream 透传 + AbortSignal 级联 + Cache-Control: no-cache, no-transform
  ▼
Matrix-Base Hono API (apps/api/src/app.ts, streamSSE)
  │  每流独立超时与 15s Keepalive 心跳 + baseFirstDeltaForwardMs 统计 + assistantLimiter 限流
  ▼
AssistantService.askStream (apps/api/src/services/assistant-service.ts)
  │  多轮 history 裁剪与检索增强 + 并发完全隔离 + 结束后引用校验
  ▼
MatrixAgentClient.streamResponse (apps/api/src/services/matrix-agent-client.ts)
  │  流式 UTF-8 TextDecoder + CRLF/LF SSE 解析 + 上游事件归一化 + receivedAtMs 采样
  ▼
Matrix-Agent Gateway (POST /v1/responses, stream: true)
```

- **无需修改 Matrix-Agent**：Matrix-Agent 已原生支持 `POST /v1/responses` 的 `stream: true`、多轮 `messages` 以及客户端中断信号传播。
- **长连接防断开**：`apps/api/src/index.ts` 为 `Bun.serve` 设置 `idleTimeout`（60s–255s，基于 `AI_ASSISTANT_TIMEOUT_MS + 15s`），并配合 Hono SSE 路由的 15s `: keepalive\n\n` 心跳，避免本地 MLX 长 prefill 期间被默认 10s 空闲超时断开。

---

## 2. 统一 SSE 事件契约

共享 Zod Schema 定义在 `packages/schemas/src/api.ts`，并在 `packages/schemas/src/openapi.ts` / `openapi.json` 注册 `POST /api/v1/assistant/stream`（已同步执行 `bun run api:generate`）。

| 事件名称                     | 说明                                   | 主要字段                                                                                           |
| ---------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `response.created`           | 请求已创建、检索完成                   | `id`, `requestId`, `model?`, `createdAt`                                                           |
| `citations`                  | Base 扩展事件（候选来源 / 校验后来源） | `requestId`, `citations[]`, `grounded`, `validated`, `referenced[]?`                               |
| `response.output_text.delta` | 增量文本                               | `id`, `requestId`, `delta`                                                                         |
| `response.completed`         | 生成完成且引用校验通过                 | `id`, `requestId`, `answer`, `citations[]`, `grounded`, `citationValidation?`, `usage?`, `metrics` |
| `response.failed`            | 生成失败或引用校验拦截                 | `id?`, `requestId`, `code`, `message`, `retryable`                                                 |
| `response.cancelled`         | 请求已取消                             | `id?`, `requestId`, `reason`                                                                       |

### Matrix-Agent Gateway 事件归一化

`MatrixAgentClient.streamResponse` 将上游事件统一映射为内部流式联合类型：

| Matrix-Agent 上游事件                             | Matrix-Base 归一化事件                              |
| ------------------------------------------------- | --------------------------------------------------- |
| `response.created`                                | `response.created`                                  |
| `response.delta` / `response.output_text.delta`   | `response.output_text.delta`（附加 `receivedAtMs`） |
| `response.completed`                              | `response.completed`                                |
| `response.error`（`code === "CANCELLED"`）        | `response.cancelled`                                |
| `response.error`（其他错误码）/ `response.failed` | `response.failed`（保留 `retryable`）               |
| `response.cancelled`                              | `response.cancelled`                                |

---

## 3. 关键设计保障

- **多轮对话上下文**：
  - `AssistantQuestion` 新增可选 `history` 字段（最多 20 条，严格校验 `role: "user" | "assistant"`）。
  - `trimAssistantHistory` 保留最近 10 条消息且总字符数不超过 12,000（按从新到旧裁剪）。
  - 当问题较短（`< 32` 字符）或主检索为空且存在上一轮用户问题时，自动执行上下文检索合并并去重（上限 `maxSources`），同时保持 `[1]..[N]` 索引与引用卡片一致。
  - 多轮模式下禁用单轮本地快捷查询与单轮缓存，避免上下文串扰。
- **引用校验（Fail-Closed）**：
  - 流式生成开始前先推送候选来源（`validated: false`，前端显示为“候选来源 · 完成后校验引用”）。
  - 文本生成结束后执行 `validateAssistantCitations`，若无有效引用或引用越界，服务端发出 `response.failed`（`code: "AI_CITATIONS_INVALID"`, `retryable: false`），前端清空未校验部分输出并提示拦截原因。
  - 校验通过后再推送 `citations`（`validated: true`, `referenced`）和 `response.completed`。
- **取消、断连、超时与错误处理**：
  - `apps/web/lib/proxy.ts` 通过 `ReadableStream` 的 `pull`/`cancel` 直接透传分块并级联 `AbortController`，避免 `arrayBuffer()` 缓冲。
  - `apps/api/src/app.ts` 将 `/api/v1/assistant/stream` 排除在通用 `Promise.race` 中间件超时之外，改由 `streamSSE` 内部管理独立超时、心跳与 `iterator.return(undefined)` 资源清理，并与 `/api/v1/assistant` 共享 `assistantLimiter` 限流。
  - 覆盖 `AI_UNAVAILABLE`、`AI_TIMEOUT`、`AI_CITATIONS_INVALID`、`AI_CONTEXT_LIMIT`、`NETWORK_ERROR` 与 `REQUEST_ABORTED`。
- **中文多字节安全**：
  - `MatrixAgentClient.streamResponse` 与前端 `streamAssistantAnswer` 均采用单实例流式 `new TextDecoder("utf-8")` 配合 `{ stream: true }` 和 EOF flush，并正确处理跨分块的 `\r\n` / `\n` 边界，确保 3 字节中文字符被任意切分也不会出现乱码或截断。
- **并发完全隔离**：
  - `askStream` 不共享 `pending` Map，每次调用持有独立的 `requestId`、`responseId`、`AbortController` 与文本缓冲区。

---

## 4. 前端交互优化

- **SSE 客户端与共享 Hook**：新增 `apps/web/lib/assistant-stream.ts` 与 `apps/web/lib/use-assistant-chat.ts`，统一驱动全页助手 `AssistantPanel` 与侧边抽屉 `AssistantDrawer`（卸载时自动 abort 活跃流）。
- **Streamdown 增量渲染**：`apps/web/components/assistant-markdown.tsx` 支持 `isStreaming` 并透传至 `Streamdown` 的 `isAnimating`，配合 `@streamdown/cjk`、`@streamdown/math`（KaTeX）和 `@streamdown/mermaid`：
  - 未完成的加粗等 Markdown 增量平滑渲染；
  - 未完成的 Mermaid 代码块在流式阶段展示加载占位，完成后切换为 `[data-streamdown="mermaid-block"]` 图表。
- **交互控制与状态**：新增 `apps/web/components/assistant-message-list.tsx` 与 `AssistantComposer` 的 `onStop` 按钮，支持停止生成（保留已输出内容并标记已停止）、重新生成（仅携带目标轮次之前的历史）、复制回答（Clipboard API + “已复制”反馈）、新对话/清空、检索中/生成中加载状态与引用来源跳转（高亮实际被引用的编号），并同步补全 `apps/web/messages/zh.json` 与 `apps/web/messages/en.json`。

---

## 5. 性能统计（模型 TTFT 与 Base 转发耗时分离）

`response.completed.metrics` 与服务端 `assistant_stream_metrics` 日志分别记录：

- `retrievalMs`：目录检索耗时
- `modelFirstTokenMs`：上游请求发出到收到 Gateway 首个文本增量的时间（模型推理 TTFT）
- `baseFirstDeltaForwardMs`：Gateway 首个增量到达 Base 到 Hono `streamSSE` 写入完成的时间
- `totalDurationMs`：端到端总耗时

运行 `bun run stream:verify`（20 次受控回环压测，模拟模型 TTFT = 50ms，经 `MatrixAgentClient -> AssistantService -> Hono streamSSE -> Next.js proxyToApi -> Client` 全链路）：

| 指标                                            | 实测结果                                       | 目标                |
| ----------------------------------------------- | ---------------------------------------------- | ------------------- |
| `modelFirstTokenMs`（模拟 50ms TTFT）           | P50 = `51.54ms`, P95 = `51.68ms`               | 单独统计            |
| `apiInternalForwardMs`（Hono API 内部）         | P95 = `0.08ms`                                 | —                   |
| `baseTotalForwardOverheadMs`（Base 额外总延迟） | P50 = `0.50ms`, P95 = `0.60ms`, Max = `0.66ms` | P95 ≤ 100ms（通过） |
| `stop_and_disconnect`（中断至上游 abort）       | `1.09ms`，活跃任务残留 = `0`                   | < 1000ms（通过）    |
| `utf8_chinese_split_chunks`（3 字节切分）       | PASS（0 个 `\uFFFD`）                          | 无乱码无截断        |
| `citation_validation_fail_closed`（`[9]` 越界） | PASS（`AI_CITATIONS_INVALID`）                 | 校验拦截            |
| `concurrent_isolation_10x`（10 路并发）         | PASS（活跃任务残留 = `0`）                     | 无跨用户混入        |
| `multi_turn_history_forwarding`                 | PASS（`messages.length === 3`）                | 上下文透传          |

---

## 6. 验收清单与验证结果

| 验收项目             | 命令 / 方法                                     | 结果                                                                                                      |
| -------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Biome 代码检查       | `bun run check`                                 | PASS（439 files，0 Error / 0 Warning）                                                                    |
| TypeScript 类型检查  | `HOME=/tmp bun run typecheck`                   | PASS（5/5 packages）                                                                                      |
| 单元与集成测试       | `HOME=/tmp bun --env-file=.env run test`        | PASS（111/111：`database` 5、`schemas` 11、`api` 82、`web` 13）                                           |
| OpenAPI & Orval 生成 | `bun run api:generate`                          | PASS（已新增 `/api/v1/assistant/stream` 与 `AssistantHistoryMessage`）                                    |
| 生产构建与体积预算   | `HOME=/tmp bun run build && bun run size:check` | PASS（API `4.17 MB`，Web 总计 `5.45 MiB`，最大 chunk `976.7 KB`）                                         |
| 流式基准与安全性验证 | `bun run stream:verify`                         | PASS（Base 转发 P95 = `0.60ms`，取消延迟 = `1.09ms`）                                                     |
| 跨仓库 Gateway 契约  | `bun run gateway:verify -- --cross-repo`        | PASS（9/9，含真实 `runApp()` `POST /v1/responses` `stream=true` + `askStream`）                           |
| Playwright E2E       | `bun run e2e`                                   | PASS（6/6，含流式 Markdown、KaTeX 数学公式、Mermaid 图表、引用跳转、复制、重新生成、多轮历史与 503 降级） |
