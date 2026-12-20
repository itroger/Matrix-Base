import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  collectStrictFailures,
  computeAssistantMetrics,
  computeSearchMetrics,
  GoldenDatasetSchema,
} from "./ai-evaluation";

test("golden AI evaluation dataset parses and covers English and Chinese search and assistant queries", () => {
  const raw = readFileSync(
    resolve(import.meta.dir, "../fixtures/ai-golden.json"),
    "utf8",
  );
  const dataset = GoldenDatasetSchema.parse(JSON.parse(raw));
  expect(dataset.search.some((entry) => entry.language === "en")).toBe(true);
  expect(dataset.search.some((entry) => entry.language === "zh")).toBe(true);
  expect(dataset.assistant.some((entry) => entry.expectNoRecords)).toBe(true);
  expect(dataset.assistant.some((entry) => !entry.expectNoRecords)).toBe(true);
});

test("search metrics compute recall@5, MRR@5 and per-language recall", () => {
  const metrics = computeSearchMetrics([
    { id: "a", language: "en", rank: 1 },
    { id: "b", language: "en", rank: 3 },
    { id: "c", language: "zh", rank: 6 },
    { id: "d", language: "zh", rank: null },
  ]);
  expect(metrics.evaluated).toBe(4);
  expect(metrics.recallAt5).toBe(0.5);
  expect(metrics.mrrAt5).toBe(0.3333);
  expect(metrics.englishRecallAt5).toBe(1);
  expect(metrics.chineseEvaluated).toBe(2);
  expect(metrics.chineseRecallAt5).toBe(0);
});

test("assistant metrics distinguish retrieval, citation reliability, answer accuracy and honesty", () => {
  const metrics = computeAssistantMetrics([
    {
      id: "a",
      expectNoRecords: false,
      retrievalHit: true,
      citationValid: true,
      answerMentioned: true,
      noRecordHonest: false,
    },
    {
      id: "b",
      expectNoRecords: false,
      retrievalHit: true,
      citationValid: true,
      answerMentioned: false,
      noRecordHonest: false,
    },
    {
      id: "c",
      expectNoRecords: false,
      retrievalHit: false,
      citationValid: false,
      answerMentioned: false,
      noRecordHonest: false,
    },
    {
      id: "n1",
      expectNoRecords: true,
      retrievalHit: false,
      citationValid: false,
      answerMentioned: false,
      noRecordHonest: true,
    },
    {
      id: "n2",
      expectNoRecords: true,
      retrievalHit: false,
      citationValid: false,
      answerMentioned: false,
      noRecordHonest: false,
    },
  ]);
  expect(metrics).toEqual({
    evaluated: 5,
    expectedRecordCount: 3,
    retrievalHitRate: 2 / 3,
    citationReliability: 2 / 3,
    answerAccuracy: 1 / 3,
    noRecordCount: 2,
    noRecordHonesty: 0.5,
  });
});

test("strict AI gates fail closed on local embeddings, low metrics, skipped assistant and missing pricing", () => {
  const baseSearch = computeSearchMetrics([
    { id: "en", language: "en", rank: 1 },
    { id: "zh", language: "zh", rank: 1 },
  ]);
  const assistant = computeAssistantMetrics([
    {
      id: "expected",
      expectNoRecords: false,
      retrievalHit: true,
      citationValid: true,
      answerMentioned: true,
      noRecordHonest: false,
    },
    {
      id: "none",
      expectNoRecords: true,
      retrievalHit: false,
      citationValid: false,
      answerMentioned: false,
      noRecordHonest: true,
    },
  ]);
  const thresholds = {
    keywordRecallAt5: 0.7,
    semanticRecallAt5: 0.7,
    semanticChineseRecallAt5: 0.7,
    semanticMrrAt5: 0.4,
    assistantRetrievalHitRate: 0.8,
    assistantCitationReliability: 1,
    assistantAnswerAccuracy: 0.8,
    assistantNoRecordHonesty: 1,
  };
  const passing = collectStrictFailures({
    embeddingProductionReady: true,
    embeddingProbeOk: true,
    skippedSearchQueries: 0,
    keyword: baseSearch,
    semantic: baseSearch,
    thresholds,
    assistantRan: true,
    assistant,
    runtimeConfig: {
      maxOutputTokens: 400,
      inputCostPer1M: 0.15,
      outputCostPer1M: 0.6,
      assistantRateLimitPerMinute: 20,
      pricingConfigured: true,
    },
  });
  expect(passing).toEqual([]);

  const failing = collectStrictFailures({
    embeddingProductionReady: false,
    embeddingProbeOk: false,
    skippedSearchQueries: 1,
    keyword: computeSearchMetrics([{ id: "en", language: "en", rank: null }]),
    semantic: computeSearchMetrics([
      { id: "en", language: "en", rank: 1 },
      { id: "zh", language: "zh", rank: 1 },
    ]),
    thresholds,
    assistantRan: false,
    assistant: computeAssistantMetrics([]),
    runtimeConfig: {
      maxOutputTokens: 400,
      inputCostPer1M: 0,
      outputCostPer1M: 0,
      assistantRateLimitPerMinute: 20,
      pricingConfigured: false,
    },
  });
  expect(
    failing.some((message) => message.includes("not production-ready")),
  ).toBe(true);
  expect(failing.some((message) => message.includes("Keyword recall@5"))).toBe(
    true,
  );
  expect(failing.some((message) => message.includes("Live assistant"))).toBe(
    true,
  );
  expect(failing.some((message) => message.includes("AI pricing"))).toBe(true);
  expect(
    failing.some((message) => message.includes("unpublished records")),
  ).toBe(true);
});
