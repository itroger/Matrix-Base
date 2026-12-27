# Phase 7 · M17: 系统修复与 CI 恢复

M17 的目标是修复主分支上的静态检查报错、API 与数据导入契约断层、失效的验证脚本及构建预算漂移，恢复稳定、可重复构建、可空库初始化并可通过 CI 全部检查的工程基线。

## 一、根因摘要

1. **Biome 静态检查漂移**：`apps/web` 中新增/修改的图标 SVG、无障碍角色容器、`useEffect` 依赖列表、未使用导入和冗余 Fragment，以及 `scripts/local.ts` 中未在 `turbo.json` 声明的环境变量、`test-results/` 未排除，导致 `bun run check` 失败（12 Errors、12 Warnings、1 Info）。
2. **治理接口与数据导入断层**：提交 `cc48c94` 精简目录功能时移除了 `POST /api/v1/revisions`、`POST /api/v1/revisions/:id/review`、`POST /api/v1/publish` 与 `GET /api/v1/catalog/benchmarks`（含 `:slug`），但 Python Ingestion（`services/ingestion`）、`catalog:import*`、`api:verify`、`auth:verify`、`search:verify`、`content:verify`、`ingestion-submit` 后台任务和 `scripts/ops-load.ts` 仍依赖这些核心写入/发布/基准接口，导致数据导入和集成验证全面失效。
3. **验证脚本与当前 API 不一致**：`verify-m9.ts`、`verify-m10.ts`、`verify-m11.ts`、`verify-submission.ts` 仍调用已正式移除的 `articles`、`evidence`、`comments`、`audit`、`submissions` HTTP 路由；`verify-m12.ts` 在最近提交中被改为依赖预置 `NVIDIA B200 SXM` 数据，无法在 CI 空数据库上通过。
4. **OpenAPI / Orval 与实际路由不同步**：`/api/v1/search` 与 `/api/v1/search/semantic` 的 `type` 枚举仍包含已移除的 `benchmark`、`article`，且缺少恢复后的写入/发布/基准接口定义。
5. **构建体积预算与 E2E 断言滞后**：`8a135f2` 引入 Streamdown + KaTeX + Mermaid 后，Web JS 总体积增至约 5.45 MiB（单 chunk 最大 < 1 MiB），超出旧的 4.00 MiB 总预算；`e2e/catalog.spec.ts` 中对 `B200` 链接的精确匹配仅兼容经过 `seed-hardware-catalog.ts` 设置 `display_name` 的数据，而空库执行 `catalog:import` 后显示名称为 `B200 SXM`。
6. **`data_revisions.value` 的 `jsonb` 二次解析缺陷**：`Bun.SQL`（Bun 1.5.0）原生将 PostgreSQL `jsonb` 列（OID 3802）解码为 JS 值；`drizzle-orm@0.45.4` 默认的 `PgJsonb.mapFromDriverValue` 对字符串再次执行 `JSON.parse`，导致 `benchmark.version = "5.0"` 在 `.select()`/`.returning()` 时被静默篡改为数字 `5`，使 `catalog:import:benchmarks` 触发 `ZodError`。

## 二、接口保留与正式移除策略

基于业务职责与依赖关系，M17 明确固化如下 API 契约边界：

| 端点                                                                  | 策略                | 原因与职责                                                                                                                 |
| --------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/revisions`                                              | **保留并恢复**      | 唯一的数据修订写入入口，Python Ingestion 与各验证脚本依赖；要求 `submitter` / `reviewer` / `admin`                         |
| `POST /api/v1/revisions/:id/review`                                   | **保留并恢复**      | 终态审核（`verify` / `reject`）入口，支持并发锁与前驱链校验；要求 `reviewer` / `admin`                                     |
| `POST /api/v1/publish`                                                | **保留并恢复**      | 基于已验证修订头的原子发布入口，触发缓存失效与索引同步；要求 `reviewer` / `admin`                                          |
| `GET /api/v1/catalog/benchmarks`、`/:slug`                            | **保留并恢复**      | `CatalogService` 与 `CachedCatalogService` 已完整实现，`catalog:import:benchmarks`、`catalog:import:models` 与压测脚本依赖 |
| `POST /api/v1/submissions`                                            | **正式移除（404）** | `/submit` 多域编辑工作台已在 `cc48c94` 移除                                                                                |
| `GET /api/v1/catalog/articles`、`/:slug`                              | **正式移除（404）** | `/articles` 页面已在 `cc48c94` 移除                                                                                        |
| `GET /api/v1/audit`                                                   | **正式移除（404）** | `/audit` 审计页面已在 `cc48c94` 移除                                                                                       |
| `GET/POST /api/v1/revisions/:id/comments`                             | **正式移除（404）** | 修订讨论 UI 已在 `cc48c94` 移除                                                                                            |
| `GET/POST /api/v1/revisions/:id/evidence`、`GET /api/v1/evidence/:id` | **正式移除（404）** | 证据上传/下载 UI 已在 `cc48c94` 移除；底层存储单元测试 `evidence-service.test.ts` 保留                                     |

同时在 `CatalogService.publishRecord` 中补充 `hardware`（`displayName`、`officialUrl`、`launchPrice`、`sortOrder`）与 `gpuSpecs`（`cpuCores`、`fp4DensePflops`）的可选字段保护：仅在修订显式提供时更新，避免重复执行 `catalog:import` 覆盖增强元数据。

## 三、主要修改内容

### 1. Biome 0 Error / 0 Warning

- `biome.json`：排除 `test-results/` 与 `playwright-report/`。
- `turbo.json`：在 `globalPassThroughEnv` 中声明 `API_PORT`、`WEB_PORT`、`NO_PROXY`，消除 `scripts/local.ts` 的 4 项 `noUndeclaredEnvVars` 警告。
- `apps/web/app/icon.svg`、`apps/web/public/icon.svg`：添加 `<title>MatrixBase</title>`。
- `apps/web/components/asus-motherboards-catalog.tsx`：将两处 `div[role="group"]` 改为语义化 `<fieldset>`。
- `apps/web/components/assistant-composer.tsx`、`apps/web/components/assistant-drawer.tsx`：修正 `useEffect` 依赖与逻辑。
- `apps/web/components/hardware-catalog.tsx`：移除未使用的 `Badge` 导入。
- `apps/web/components/site-header.tsx`：移除冗余 Fragment 包裹。
- `apps/api/src/app.test.ts`：补充治理与基准接口单元测试，消除未使用的 `ServiceError`、`CatalogService` 导入。
- 运行 `bun run format` 统一格式化现有未对齐文件。

### 2. API、OpenAPI 3.1 与 Orval 客户端

- `apps/api/src/app.ts`：恢复 `POST /api/v1/revisions`、`POST /api/v1/revisions/:id/review`、`POST /api/v1/publish`、`GET /api/v1/catalog/benchmarks`、`GET /api/v1/catalog/benchmarks/:slug`。
- `packages/schemas/src/openapi.ts`：同步上述端点及 `CreateRevisionRequest`、`ReviewDecisionRequest`、`PublishRecordRequest`、`PublishRecordResponse`、`CatalogBenchmarkItem`、`CatalogBenchmarkListResponse` schema；将 `/api/v1/search` 与 `/api/v1/search/semantic` 的 `type` 枚举收敛为 `hardware | aiModel | technology | marketObservation`；更新 `/api/v1/status` 摘要以包含 `Matrix-Agent`。
- 重新执行 `bun run api:generate` 生成 `openapi.json` 与 `apps/web/lib/generated/*`。

### 3. 数据库 `jsonb` 解码、Python Ingestion 与数据导入流程

- `packages/database/src/schema.ts`：为 `dataRevisions.value` 使用 `bunJsonb`（`customType`，SQL 类型仍为 `jsonb`，无需数据库迁移），写入时执行 `JSON.stringify`，读取时直接透传 `Bun.SQL` 已解码值，修复 `"5.0"` 等类数字/类布尔字符串被二次解析的问题。
- `packages/database/src/schema.test.ts`：新增单元测试覆盖 `dataRevisions.value` 的 SQL 类型与 `"5.0"` / `"true"` / `5` 透传行为。
- `services/ingestion` 的提交流程（`POST /api/v1/revisions` 及 `409` 幂等复查）与恢复后的 API 契约重新对齐，全部 12 项 Python 单元测试通过。
- `apps/api/src/import-m6.ts`、`apps/api/src/import-m10.ts`：与 `import-m5.ts` 保持一致，在进程内导入服务上显式设置 `rateLimit: { enabled: false }`，避免批量导入触发 429 限流。

### 4. 验证脚本、E2E、构建预算与 CI

- `apps/api/src/verify-m9.ts`（`content:verify`）：移除 `articles` 验证，改为覆盖 `technology`、`marketObservation`（路由 `/news/:slug`）、修订覆盖发布、Meilisearch 同步及 Valkey 缓存，并断言 `/api/v1/catalog/articles` 返回 `404`。
- `apps/api/src/verify-m10.ts`（`jobs:verify`）：移除失效的 HTTP evidence 上传/下载步骤，保留 `pg-boss` 重试、死信队列、调度、`job_runs` RBAC 与清理验证，并断言已移除的 evidence HTTP 端点返回 `404`。
- 新增 `apps/api/src/verify-observability.ts`（`observability:verify`）替代 `verify-m11.ts`（`audit:verify`），删除失效的 `verify-m11.ts` 与 `verify-submission.ts`（`submission:verify`），同步更新根目录与 `apps/api/package.json`。
- `apps/api/src/verify-m12.ts`（`semantic:verify`）：改为在空库上自建并清理 `technology` 测试夹具，保留非本地向量覆盖保护，完整验证幂等重建、语义搜索、引用校验（`503 AI_CITATIONS_INVALID`）、无记录诚实拒答与未配置 fail-closed。
- `e2e/catalog.spec.ts`：将 `B200` 链接断言调整为 `/^B200(\s+SXM)?$/`，同时兼容空库 `catalog:import` 与增强种子数据。
- `scripts/check-build-size.ts`：将 Web JS 总体积预算从 `4.00 MiB` 调整为 `6.00 MiB`，保持单 chunk `2.00 MiB` 与 API bundle `5.50 MiB` 上限不变。
- `.github/workflows/ci.yml`：新增 `workflow_dispatch` 触发器；`integration` 任务将 `audit:verify` 替换为 `observability:verify` 并移除 `submission:verify`。
- 同步更新 `README.md` 与本文档。

### 5. 代码审计修复

- `apps/api/src/verify-m12.ts`：引入 `touchedIndexes` 标志位，确保非本地向量覆盖保护抛出异常时 `finally` 不会误执行 `semanticService.reindex()`。
- `packages/schemas/src/openapi.ts`：为 `GET /api/v1/jobs/runs` 补齐 `queue`/`status`/`limit` 查询参数、`400` 响应与 `sessionCookie` 鉴权；将 `GET /api/v1/catalog/technologies/{slug}` 的摘要更新为 `verified field provenance`。
- `apps/api/src/verify-m3.ts`、`verify-m7.ts`、`verify-m8.ts`：统一添加 `rateLimit: { enabled: false }`，避免受本地限流配置影响产生误报。
- `packages/database/src/schema.ts`、`schema.test.ts`：`jobRuns.result` 一并改用 `bunJsonb` 并补齐回归测试。
- 清理零引用遗留文件 `collaboration-service.ts`、`submission-service.ts` 及 `apps/web/package.json` 中未使用的 `@tanstack/react-form`、`plotly.js-basic-dist-min`、`react-plotly.js`。
- `apps/web/components/asus-motherboards-catalog.tsx`：为筛选按钮补充 `aria-pressed={active}`。

## 四、验收结果

所有本地静态检查、契约同步、单元测试、构建体积检查、空数据库初始化与集成测试、全量数据导入（含幂等重跑）、Playwright E2E 及严格数据审计均已通过：

| 验收项目         | 命令                                                                                                                                                        | 结果                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 依赖锁校验       | `bun install --frozen-lockfile`                                                                                                                             | 通过（858 installs, no changes）                                                                       |
| Biome            | `bun run check`                                                                                                                                             | 通过（424 files，0 Error、0 Warning、0 Info）                                                          |
| TypeScript       | `bun run typecheck`                                                                                                                                         | 通过（5/5 packages，0 类型错误）                                                                       |
| 单元测试         | `bun run test`                                                                                                                                              | 通过（84/84：database 5、schemas 9、api 63、web 7）                                                    |
| Python Ingestion | `bun run ingestion:test`                                                                                                                                    | 通过（12/12）                                                                                          |
| 构建与体积预算   | `bun run build && bun run size:check`                                                                                                                       | 通过（API 4.11 MB / 5.50 MiB，Web 5.45 MiB / 6.00 MiB，最大 chunk 988 KB / 2.00 MiB）                  |
| API 契约与客户端 | `bun run api:generate`                                                                                                                                      | 已重新生成 `openapi.json` 与 `apps/web/lib/generated/*`（待提交后执行 `bun run api:check` 零差异确认） |
| 空库迁移与约束   | `db:migrate`、`db:verify`（临时空库 `matrixbase_m17_ci`）                                                                                                   | 通过（0000–0010 迁移全部成功，M2 约束验证通过）                                                        |
| CI 集成套件      | `api:verify`、`auth:verify`、`search:reindex`、`search:verify`、`content:verify`、`jobs:verify`、`observability:verify`、`semantic:verify`、`status:verify` | 全部 11 项通过                                                                                         |
| GPU 数据导入     | `bun run catalog:import`（连续执行 2 次）                                                                                                                   | 通过（31 款 GPU 幂等导入）                                                                             |
| 模型数据导入     | `bun run catalog:import:models`                                                                                                                             | 通过（3 个模型清单、27 条修订）                                                                        |
| Benchmark 导入   | `bun run catalog:import:benchmarks`（连续执行 2 次）                                                                                                        | 通过（首次 10 新验证 + 2 已验证；二次 0 新验证 + 12 已验证，`version: "5.0"` 保持字符串）              |
| 索引重建         | `bun run search:reindex`、`bun run semantic:reindex`                                                                                                        | 通过（34 文档，31 hardware + 3 aiModel，768 维 `local-hash-v1-768`）                                   |
| E2E              | `bun run e2e`                                                                                                                                               | 通过（6/6，3.2s）                                                                                      |
| 严格数据审计     | `bun run data:audit -- --strict`                                                                                                                            | 通过（422/422 = 100.0% 溯源覆盖，Meilisearch 与 pgvector 均为 `inSync=true`）                          |

> 注：本地环境未安装 `gh` CLI 且本次未自动执行 `git push`。提交并推送本分支后，可通过已启用的 `workflow_dispatch` 在 GitHub Actions 上连续触发 3 次完整 CI 运行以完成远端门禁闭环。
