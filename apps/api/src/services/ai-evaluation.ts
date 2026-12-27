import { SearchTypeSchema } from "@matrixbase/schemas";
import { z } from "zod";
import type { AiRuntimeConfig } from "./ai-config";

const GoldenSearchQuerySchema = z.strictObject({
  id: z.string().min(1),
  language: z.enum(["en", "zh"]),
  query: z.string().min(1),
  expectedType: SearchTypeSchema,
  expectedSlug: z.string().min(1),
});

const GoldenAssistantQuerySchema = z
  .strictObject({
    id: z.string().min(1),
    language: z.enum(["en", "zh"]),
    question: z.string().min(1),
    expectNoRecords: z.boolean().default(false),
    expectedType: SearchTypeSchema.optional(),
    expectedSlug: z.string().min(1).optional(),
    mustMention: z.array(z.string().min(1)).default([]),
  })
  .superRefine((query, ctx) => {
    if (query.expectNoRecords) {
      if (query.expectedSlug || query.expectedType) {
        ctx.addIssue({
          code: "custom",
          message: "No-record queries must not expect a record",
        });
      }
      return;
    }
    if (!query.expectedSlug || !query.expectedType) {
      ctx.addIssue({
        code: "custom",
        message: "Grounded queries require expectedType and expectedSlug",
      });
    }
  });

export const GoldenThresholdsSchema = z.strictObject({
  keywordRecallAt5: z.number().min(0).max(1),
  semanticRecallAt5: z.number().min(0).max(1),
  semanticChineseRecallAt5: z.number().min(0).max(1),
  semanticMrrAt5: z.number().min(0).max(1),
  assistantRetrievalHitRate: z.number().min(0).max(1),
  assistantCitationReliability: z.number().min(0).max(1),
  assistantAnswerAccuracy: z.number().min(0).max(1),
  assistantNoRecordHonesty: z.number().min(0).max(1),
});

export const GoldenDatasetSchema = z.strictObject({
  search: z.array(GoldenSearchQuerySchema).min(1),
  assistant: z.array(GoldenAssistantQuerySchema).min(1),
  thresholds: GoldenThresholdsSchema,
});

export type GoldenDataset = z.infer<typeof GoldenDatasetSchema>;
export type GoldenSearchQuery = z.infer<typeof GoldenSearchQuerySchema>;
export type GoldenAssistantQuery = z.infer<typeof GoldenAssistantQuerySchema>;
export type GoldenThresholds = z.infer<typeof GoldenThresholdsSchema>;

export interface SearchEvalResult {
  id: string;
  language: "en" | "zh";
  rank: number | null;
}

export interface SearchMetrics {
  evaluated: number;
  recallAt5: number;
  mrrAt5: number;
  englishEvaluated: number;
  englishRecallAt5: number;
  chineseEvaluated: number;
  chineseRecallAt5: number;
}

function isHit(result: SearchEvalResult): boolean {
  return (
    result.rank !== null &&
    Number.isInteger(result.rank) &&
    result.rank >= 1 &&
    result.rank <= 5
  );
}

function recall(results: SearchEvalResult[]): number {
  if (results.length === 0) return 0;
  return results.filter(isHit).length / results.length;
}

export function computeSearchMetrics(
  results: SearchEvalResult[],
): SearchMetrics {
  const english = results.filter((result) => result.language === "en");
  const chinese = results.filter((result) => result.language === "zh");
  const mrrAt5 =
    results.length === 0
      ? 0
      : results.reduce(
          (sum, result) =>
            sum + (isHit(result) && result.rank !== null ? 1 / result.rank : 0),
          0,
        ) / results.length;
  return {
    evaluated: results.length,
    recallAt5: recall(results),
    mrrAt5: Number(mrrAt5.toFixed(4)),
    englishEvaluated: english.length,
    englishRecallAt5: recall(english),
    chineseEvaluated: chinese.length,
    chineseRecallAt5: recall(chinese),
  };
}

export interface AssistantEvalResult {
  id: string;
  expectNoRecords: boolean;
  retrievalHit: boolean;
  citationValid: boolean;
  answerMentioned: boolean;
  noRecordHonest: boolean;
}

export interface AssistantMetrics {
  evaluated: number;
  expectedRecordCount: number;
  retrievalHitRate: number;
  citationReliability: number;
  answerAccuracy: number;
  noRecordCount: number;
  noRecordHonesty: number;
}

function rate(numerator: number, denominator: number): number {
  if (denominator === 0) return 0;
  return numerator / denominator;
}

export function computeAssistantMetrics(
  results: AssistantEvalResult[],
): AssistantMetrics {
  const expected = results.filter((result) => !result.expectNoRecords);
  const noRecords = results.filter((result) => result.expectNoRecords);
  return {
    evaluated: results.length,
    expectedRecordCount: expected.length,
    retrievalHitRate: rate(
      expected.filter((result) => result.retrievalHit).length,
      expected.length,
    ),
    citationReliability: rate(
      expected.filter((result) => result.citationValid).length,
      expected.length,
    ),
    answerAccuracy: rate(
      expected.filter(
        (result) =>
          result.retrievalHit && result.citationValid && result.answerMentioned,
      ).length,
      expected.length,
    ),
    noRecordCount: noRecords.length,
    noRecordHonesty: rate(
      noRecords.filter((result) => result.noRecordHonest).length,
      noRecords.length,
    ),
  };
}

export interface StrictGateInput {
  embeddingProductionReady: boolean;
  embeddingProbeOk: boolean;
  skippedSearchQueries: number;
  keyword: SearchMetrics;
  semantic: SearchMetrics;
  thresholds: GoldenThresholds;
  assistantRan: boolean;
  assistant: AssistantMetrics;
  runtimeConfig: AiRuntimeConfig;
  deprecatedEnvVars?: string[];
  gatewayHealthy?: boolean;
  chatModelCheck?: { available: boolean; reason?: string };
  embeddingModelCheck?: { available: boolean; reason?: string };
}

export function collectStrictFailures(input: StrictGateInput): string[] {
  const failures: string[] = [];
  if (!input.embeddingProductionReady) {
    failures.push(
      "Embedding provider is not production-ready (set EMBEDDING_PROVIDER=matrix-agent with MATRIX_AGENT_URL, MATRIX_AGENT_TOKEN and AI_EMBEDDING_MODEL)",
    );
  }
  if (!input.embeddingProbeOk) {
    failures.push("Embedding provider probe failed dimension/finite checks");
  }
  if (input.skippedSearchQueries > 0) {
    failures.push(
      `${input.skippedSearchQueries} golden search queries target unpublished records; update the golden dataset or publish the expected records`,
    );
  }
  if (input.keyword.recallAt5 < input.thresholds.keywordRecallAt5) {
    failures.push(
      `Keyword recall@5 ${input.keyword.recallAt5.toFixed(3)} is below ${input.thresholds.keywordRecallAt5}`,
    );
  }
  if (input.semantic.recallAt5 < input.thresholds.semanticRecallAt5) {
    failures.push(
      `Semantic recall@5 ${input.semantic.recallAt5.toFixed(3)} is below ${input.thresholds.semanticRecallAt5}`,
    );
  }
  if (input.semantic.chineseEvaluated === 0) {
    failures.push("No Chinese semantic golden queries were evaluated");
  } else if (
    input.semantic.chineseRecallAt5 < input.thresholds.semanticChineseRecallAt5
  ) {
    failures.push(
      `Chinese semantic recall@5 ${input.semantic.chineseRecallAt5.toFixed(3)} is below ${input.thresholds.semanticChineseRecallAt5}`,
    );
  }
  if (input.semantic.mrrAt5 < input.thresholds.semanticMrrAt5) {
    failures.push(
      `Semantic MRR@5 ${input.semantic.mrrAt5.toFixed(3)} is below ${input.thresholds.semanticMrrAt5}`,
    );
  }
  if (!input.assistantRan) {
    failures.push(
      "Live assistant evaluation did not run (configure MATRIX_AGENT_URL, MATRIX_AGENT_TOKEN and AI_MODEL)",
    );
  } else {
    if (
      input.assistant.retrievalHitRate <
      input.thresholds.assistantRetrievalHitRate
    ) {
      failures.push(
        `Assistant retrieval hit rate ${input.assistant.retrievalHitRate.toFixed(3)} is below ${input.thresholds.assistantRetrievalHitRate}`,
      );
    }
    if (
      input.assistant.citationReliability <
      input.thresholds.assistantCitationReliability
    ) {
      failures.push(
        `Assistant citation reliability ${input.assistant.citationReliability.toFixed(3)} is below ${input.thresholds.assistantCitationReliability}`,
      );
    }
    if (
      input.assistant.answerAccuracy < input.thresholds.assistantAnswerAccuracy
    ) {
      failures.push(
        `Assistant answer accuracy ${input.assistant.answerAccuracy.toFixed(3)} is below ${input.thresholds.assistantAnswerAccuracy}`,
      );
    }
    if (input.assistant.noRecordCount === 0) {
      failures.push("No no-record assistant golden queries were evaluated");
    } else if (
      input.assistant.noRecordHonesty <
      input.thresholds.assistantNoRecordHonesty
    ) {
      failures.push(
        `Assistant no-record honesty ${input.assistant.noRecordHonesty.toFixed(3)} is below ${input.thresholds.assistantNoRecordHonesty}`,
      );
    }
  }
  if (!input.runtimeConfig.pricingConfigured) {
    failures.push(
      "AI pricing is not configured (set AI_INPUT_COST_PER_1M_TOKENS and AI_OUTPUT_COST_PER_1M_TOKENS)",
    );
  }
  if (input.runtimeConfig.maxOutputTokens <= 0) {
    failures.push("AI_MAX_OUTPUT_TOKENS must be positive");
  }
  if (input.runtimeConfig.assistantRateLimitPerMinute <= 0) {
    failures.push("RATE_LIMIT_ASSISTANT_MAX must be positive");
  }
  if (input.deprecatedEnvVars && input.deprecatedEnvVars.length > 0) {
    failures.push(
      `Deprecated AI environment variables are set: ${input.deprecatedEnvVars.join(", ")}`,
    );
  }
  if (input.gatewayHealthy === false) {
    failures.push("Matrix-Agent gateway health check did not report ok");
  }
  if (input.embeddingModelCheck && !input.embeddingModelCheck.available) {
    failures.push(
      input.embeddingModelCheck.reason ??
        "Configured embedding model is unavailable on Matrix-Agent",
    );
  }
  if (input.chatModelCheck && !input.chatModelCheck.available) {
    failures.push(
      input.chatModelCheck.reason ??
        "Configured chat model is unavailable on Matrix-Agent",
    );
  }
  return failures;
}
