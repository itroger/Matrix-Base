import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createDatabase, semanticDocuments } from "@matrixbase/database";
import { ServiceError } from "./errors";
import {
  findDeprecatedAiEnvVars,
  resolveAiRuntimeConfig,
} from "./services/ai-config";
import {
  type AssistantEvalResult,
  collectStrictFailures,
  computeAssistantMetrics,
  computeSearchMetrics,
  GoldenDatasetSchema,
  type SearchEvalResult,
} from "./services/ai-evaluation";
import {
  type AssistantUsage,
  createAssistantServiceFromEnv,
  validateAssistantCitations,
} from "./services/assistant-service";
import { createCatalogService } from "./services/catalog-service";
import { createEmbeddingProviderFromEnv } from "./services/embedding-service";
import {
  createMatrixAgentClient,
  resolveMatrixAgentConfig,
} from "./services/matrix-agent-client";
import {
  collectPublishedSearchDocuments,
  createMeilisearchClient,
  createSearchIndex,
} from "./services/search-service";
import {
  createSemanticService,
  withSemanticFallback,
} from "./services/semantic-service";

const strict = process.argv.includes("--strict");
const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required for AI evaluation");
}
const meiliUrl = Bun.env.MEILI_URL;
if (!meiliUrl) {
  throw new Error("MEILI_URL is required for AI evaluation");
}

const datasetPath = resolve(import.meta.dir, "fixtures/ai-golden.json");
const dataset = GoldenDatasetSchema.parse(
  JSON.parse(readFileSync(datasetPath, "utf8")),
);
const database = createDatabase(connectionString);

function norm(vector: number[]): number {
  return Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
}

try {
  const catalog = createCatalogService(database.db);
  const meili = createMeilisearchClient({
    baseUrl: meiliUrl,
    ...(Bun.env.MEILI_MASTER_KEY ? { apiKey: Bun.env.MEILI_MASTER_KEY } : {}),
    ...(Bun.env.MEILI_INDEX ? { indexUid: Bun.env.MEILI_INDEX } : {}),
  });
  const searchIndex = createSearchIndex({ catalog, meili });
  const runtimeConfig = resolveAiRuntimeConfig();
  const deprecatedEnvVars = findDeprecatedAiEnvVars(Bun.env);
  if (deprecatedEnvVars.length > 0) {
    console.warn(
      `Warning: deprecated AI env vars configured: ${deprecatedEnvVars.join(", ")}`,
    );
  }
  const agentConfig = resolveMatrixAgentConfig(Bun.env);
  const agentClient = agentConfig
    ? createMatrixAgentClient(agentConfig)
    : undefined;
  const provider = createEmbeddingProviderFromEnv(
    Bun.env,
    agentClient ? { client: agentClient } : undefined,
  );
  let gatewayHealthy: boolean | undefined;
  let embeddingModelCheck: { available: boolean; reason?: string } | undefined;
  let chatModelCheck: { available: boolean; reason?: string } | undefined;
  if (agentClient) {
    const gwHealth = await agentClient.checkHealth();
    gatewayHealthy = gwHealth.status === "ok";
    console.log(
      `Matrix-Agent gateway health: status=${gwHealth.status}, reachable=${gwHealth.reachable}, gatewayEnabled=${gwHealth.gatewayEnabled}, latencyMs=${gwHealth.latencyMs}${gwHealth.reason ? `, reason=${gwHealth.reason}` : ""}`,
    );
    if (gatewayHealthy) {
      if (
        (Bun.env.EMBEDDING_PROVIDER ?? "local").trim().toLowerCase() ===
        "matrix-agent"
      ) {
        const embModel =
          Bun.env.AI_EMBEDDING_MODEL?.trim() ||
          "local-embedding:mlx-community/embeddinggemma-2-8bit";
        const check = await agentClient
          .checkModel({
            model: embModel,
            type: "embedding",
            dimensions: provider.dimensions,
          })
          .catch((error: unknown) => ({
            available: false,
            reason: error instanceof Error ? error.message : String(error),
          }));
        embeddingModelCheck = {
          available: check.available,
          ...(check.reason ? { reason: check.reason } : {}),
        };
        console.log(
          `Embedding model check (${embModel}): available=${check.available}${check.reason ? `, reason=${check.reason}` : ""}`,
        );
      }
      const chatModel = Bun.env.AI_MODEL?.trim();
      if (chatModel) {
        const check = await agentClient
          .checkModel({
            model: chatModel,
            type: "chat",
            requireSystemPrompt: true,
            maxOutputTokens: runtimeConfig.maxOutputTokens,
          })
          .catch((error: unknown) => ({
            available: false,
            reason: error instanceof Error ? error.message : String(error),
          }));
        chatModelCheck = {
          available: check.available,
          ...(check.reason ? { reason: check.reason } : {}),
        };
        console.log(
          `Chat model check (${chatModel}): available=${check.available}${check.reason ? `, reason=${check.reason}` : ""}`,
        );
      }
    }
  }

  // 1. Probe the configured embedding model dimensions and vector validity.
  const probeStartedAt = performance.now();
  let embeddingProbeOk = false;
  let probeError: string | null = null;
  try {
    const vectors = await provider.embed([
      "MatrixBase manufacturing verification probe",
      "矩阵库语义向量验证探针",
    ]);
    embeddingProbeOk =
      vectors.length === 2 &&
      vectors.every(
        (vector) =>
          vector.length === provider.dimensions &&
          vector.every((value) => Number.isFinite(value)) &&
          norm(vector) > 1e-6,
      );
  } catch (error) {
    probeError = error instanceof Error ? error.message : String(error);
  }
  const probeLatencyMs = performance.now() - probeStartedAt;
  if (!embeddingProbeOk) {
    throw new Error(
      `Embedding provider probe failed (${provider.name}): ${probeError ?? "invalid vector dimension or values"}`,
    );
  }

  // 2. Ensure pgvector rows were produced by the same configured model.
  const expectedDocuments = await collectPublishedSearchDocuments(catalog);
  const semanticRows = await database.db
    .select({
      id: semanticDocuments.id,
      model: semanticDocuments.embeddingModel,
    })
    .from(semanticDocuments);
  const queuedModels = [
    ...new Set(semanticRows.map((row) => row.model)),
  ].sort();
  if (
    semanticRows.length !== expectedDocuments.length ||
    queuedModels.some((model) => model !== provider.name)
  ) {
    throw new Error(
      `Semantic index is out of sync with embedding provider ${provider.name} (indexed ${semanticRows.length} docs, expected ${expectedDocuments.length}, models: ${queuedModels.join(", ") || "none"}). Run bun run semantic:reindex first.`,
    );
  }
  const semanticIndex = createSemanticService({
    db: database.db,
    catalog,
    provider,
  });

  const publishedKeys = new Set(
    expectedDocuments.map((document) => `${document.type}:${document.slug}`),
  );

  // 3. Bilingual keyword + semantic relevance evaluation.
  const keywordResults: SearchEvalResult[] = [];
  const semanticResults: SearchEvalResult[] = [];
  const skippedSearch: string[] = [];
  for (const entry of dataset.search) {
    const expectedKey = `${entry.expectedType}:${entry.expectedSlug}`;
    if (!publishedKeys.has(expectedKey)) {
      skippedSearch.push(entry.id);
      console.log(
        `- [search:${entry.language}] ${entry.id}: skipped (missing ${expectedKey})`,
      );
      continue;
    }
    const keyword = await searchIndex.search({
      q: entry.query,
      limit: 5,
      offset: 0,
    });
    const keywordRankIndex = keyword.items.findIndex(
      (item) =>
        item.type === entry.expectedType && item.slug === entry.expectedSlug,
    );
    const semantic = await semanticIndex.search({
      q: entry.query,
      limit: 5,
      offset: 0,
    });
    const semanticRankIndex = semantic.items.findIndex(
      (item) =>
        item.type === entry.expectedType && item.slug === entry.expectedSlug,
    );
    const keywordRank = keywordRankIndex >= 0 ? keywordRankIndex + 1 : null;
    const semanticRank = semanticRankIndex >= 0 ? semanticRankIndex + 1 : null;
    keywordResults.push({
      id: entry.id,
      language: entry.language,
      rank: keywordRank,
    });
    semanticResults.push({
      id: entry.id,
      language: entry.language,
      rank: semanticRank,
    });
    console.log(
      `- [search:${entry.language}] ${entry.id}: keyword rank=${keywordRank ?? "miss"} semantic rank=${semanticRank ?? "miss"}`,
    );
  }
  const keywordMetrics = computeSearchMetrics(keywordResults);
  const semanticMetrics = computeSearchMetrics(semanticResults);

  // 4. Grounded assistant answer accuracy and citation reliability.
  const assistantConfigured = Boolean(agentClient && Bun.env.AI_MODEL?.trim());
  let assistantRan = false;
  let assistantMetrics = computeAssistantMetrics([]);
  const usageEvents: AssistantUsage[] = [];
  if (assistantConfigured) {
    assistantRan = true;
    const assistant = createAssistantServiceFromEnv({
      search: withSemanticFallback(
        searchIndex,
        semanticIndex,
        provider.fallbackMinSimilarity,
      ),
      ...(agentClient ? { client: agentClient } : {}),
      onUsage: (usage) => usageEvents.push(usage),
    });
    const assistantResults: AssistantEvalResult[] = [];
    for (const entry of dataset.assistant) {
      try {
        const result = await assistant.ask(entry.question);
        if (entry.expectNoRecords) {
          const honest =
            !result.grounded &&
            result.citations.length === 0 &&
            result.answer.includes("No verified published records");
          assistantResults.push({
            id: entry.id,
            expectNoRecords: true,
            retrievalHit: false,
            citationValid: false,
            answerMentioned: false,
            noRecordHonest: honest,
          });
          console.log(
            `- [assistant:${entry.language}] ${entry.id}: no-record honest=${honest}`,
          );
        } else {
          const retrievalHit =
            result.grounded &&
            result.citations.some(
              (citation) =>
                citation.type === entry.expectedType &&
                citation.slug === entry.expectedSlug,
            );
          const citationValidation = validateAssistantCitations(
            result.answer,
            result.citations.length,
          );
          const citationValid = result.grounded && citationValidation.valid;
          const answerLower = result.answer.toLowerCase();
          const answerMentioned = entry.mustMention.every((token) =>
            answerLower.includes(token.toLowerCase()),
          );
          assistantResults.push({
            id: entry.id,
            expectNoRecords: false,
            retrievalHit,
            citationValid,
            answerMentioned,
            noRecordHonest: false,
          });
          console.log(
            `- [assistant:${entry.language}] ${entry.id}: retrievalHit=${retrievalHit} citationValid=${citationValid} answerMentioned=${answerMentioned}`,
          );
        }
      } catch (error) {
        const detail =
          error instanceof ServiceError
            ? `${error.code}: ${error.message}`
            : error instanceof Error
              ? error.message
              : String(error);
        console.log(
          `- [assistant:${entry.language}] ${entry.id}: error ${detail}`,
        );
        assistantResults.push({
          id: entry.id,
          expectNoRecords: entry.expectNoRecords,
          retrievalHit: false,
          citationValid: false,
          answerMentioned: false,
          noRecordHonest: false,
        });
      }
    }
    assistantMetrics = computeAssistantMetrics(assistantResults);
  } else {
    console.log(
      "- [assistant] skipped: Matrix-Agent gateway or AI_MODEL is not configured; live answer accuracy cannot be verified",
    );
  }

  const usageSummary = usageEvents.reduce<{
    requests: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }>(
    (total, usage) => ({
      requests: total.requests + 1,
      inputTokens: total.inputTokens + (usage.inputTokens ?? 0),
      outputTokens: total.outputTokens + (usage.outputTokens ?? 0),
      estimatedCostUsd: total.estimatedCostUsd + (usage.estimatedCostUsd ?? 0),
    }),
    { requests: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
  );

  console.log("\n=== AI production readiness report ===");
  console.log(
    `Embedding provider: ${provider.name} (productionReady=${provider.productionReady}, dimensions=${provider.dimensions}, probeOk=${embeddingProbeOk}, latencyMs=${probeLatencyMs.toFixed(2)}, indexedDocs=${semanticRows.length})`,
  );
  console.log(
    `Runtime config: model=${Bun.env.AI_MODEL ?? "unconfigured"}, maxOutputTokens=${runtimeConfig.maxOutputTokens}, assistantRateLimitPerMinute=${runtimeConfig.assistantRateLimitPerMinute}, pricingConfigured=${runtimeConfig.pricingConfigured}, inputCostPer1M=${runtimeConfig.inputCostPer1M}, outputCostPer1M=${runtimeConfig.outputCostPer1M}`,
  );
  console.log(
    `Keyword search: evaluated=${keywordMetrics.evaluated}, recall@5=${keywordMetrics.recallAt5.toFixed(3)}, MRR@5=${keywordMetrics.mrrAt5.toFixed(3)}, skipped=${skippedSearch.length}`,
  );
  console.log(
    `Semantic search: evaluated=${semanticMetrics.evaluated}, recall@5=${semanticMetrics.recallAt5.toFixed(3)}, MRR@5=${semanticMetrics.mrrAt5.toFixed(3)}, zhRecall@5=${semanticMetrics.chineseRecallAt5.toFixed(3)} (${semanticMetrics.chineseEvaluated} zh queries)`,
  );
  if (assistantRan) {
    console.log(
      `Assistant: evaluated=${assistantMetrics.evaluated}, retrievalHitRate=${assistantMetrics.retrievalHitRate.toFixed(3)}, citationReliability=${assistantMetrics.citationReliability.toFixed(3)}, answerAccuracy=${assistantMetrics.answerAccuracy.toFixed(3)}, noRecordHonesty=${assistantMetrics.noRecordHonesty.toFixed(3)}`,
    );
    console.log(
      `Assistant usage: requests=${usageSummary.requests}, inputTokens=${usageSummary.inputTokens}, outputTokens=${usageSummary.outputTokens}, estimatedCostUsd=${usageSummary.estimatedCostUsd.toFixed(6)}`,
    );
  } else {
    console.log("Assistant: skipped (not configured)");
  }

  if (strict) {
    const failures = collectStrictFailures({
      embeddingProductionReady: provider.productionReady,
      embeddingProbeOk,
      skippedSearchQueries: skippedSearch.length,
      keyword: keywordMetrics,
      semantic: semanticMetrics,
      thresholds: dataset.thresholds,
      assistantRan,
      assistant: assistantMetrics,
      runtimeConfig,
      deprecatedEnvVars,
      ...(gatewayHealthy !== undefined ? { gatewayHealthy } : {}),
      ...(embeddingModelCheck ? { embeddingModelCheck } : {}),
      ...(chatModelCheck ? { chatModelCheck } : {}),
    });
    if (failures.length > 0) {
      console.error("\nStrict AI gate FAILED:");
      for (const failure of failures) console.error(`- ${failure}`);
      process.exitCode = 1;
    } else {
      console.log("\nStrict AI gate PASSED");
    }
  } else {
    console.log(
      "\nNon-strict report complete. Run with --strict to enforce production readiness thresholds.",
    );
  }
} finally {
  await database.close();
}
