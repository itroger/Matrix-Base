import { expect, test } from "bun:test";
import {
  DEPRECATED_AI_ENV_VARS,
  estimateAiCostUsd,
  findDeprecatedAiEnvVars,
  MATRIX_BASE_DEPRECATED_ENV_VARS,
  resolveAiRuntimeConfig,
} from "./ai-config";

test("AI runtime config resolves cost, output cap and rate limit settings", () => {
  expect(resolveAiRuntimeConfig({})).toEqual({
    maxOutputTokens: 400,
    inputCostPer1M: 0,
    outputCostPer1M: 0,
    assistantRateLimitPerMinute: 20,
    pricingConfigured: false,
  });
  expect(
    resolveAiRuntimeConfig({
      AI_MAX_OUTPUT_TOKENS: "256",
      AI_INPUT_COST_PER_1M_TOKENS: "0.15",
      AI_OUTPUT_COST_PER_1M_TOKENS: "0.60",
      RATE_LIMIT_ASSISTANT_MAX: "12",
    }),
  ).toEqual({
    maxOutputTokens: 256,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
    assistantRateLimitPerMinute: 12,
    pricingConfigured: true,
  });
});

test("AI runtime config fails closed on invalid numeric values", () => {
  expect(() => resolveAiRuntimeConfig({ AI_MAX_OUTPUT_TOKENS: "0" })).toThrow(
    /AI_MAX_OUTPUT_TOKENS/,
  );
  expect(() =>
    resolveAiRuntimeConfig({ AI_INPUT_COST_PER_1M_TOKENS: "-1" }),
  ).toThrow(/AI_INPUT_COST_PER_1M_TOKENS/);
  expect(() =>
    resolveAiRuntimeConfig({ RATE_LIMIT_ASSISTANT_MAX: "1.5" }),
  ).toThrow(/RATE_LIMIT_ASSISTANT_MAX/);
});

test("assistant cost estimation uses configured per-million token prices", () => {
  expect(
    estimateAiCostUsd(
      { inputTokens: 2_000, outputTokens: 1_000 },
      { inputCostPer1M: 1, outputCostPer1M: 2 },
    ),
  ).toBe(0.004);
  expect(estimateAiCostUsd({}, { inputCostPer1M: 1, outputCostPer1M: 2 })).toBe(
    0,
  );
});

test("findDeprecatedAiEnvVars reports Matrix-Base and optional vendor legacy keys", () => {
  expect(findDeprecatedAiEnvVars({})).toEqual([]);
  expect(
    findDeprecatedAiEnvVars({
      AI_API_KEY: "legacy-key",
      AI_PROVIDER: "openai",
      OPENAI_API_KEY: "sk-vendor",
      AI_BASE_URL: "   ",
    }),
  ).toEqual(["AI_API_KEY", "AI_PROVIDER"]);
  expect(
    findDeprecatedAiEnvVars(
      {
        AI_API_KEY: "legacy-key",
        OPENAI_API_KEY: "sk-vendor",
        GEMINI_API_KEY: "gm-vendor",
      },
      { includeVendorKeys: true },
    ),
  ).toEqual(["AI_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY"]);
  expect(DEPRECATED_AI_ENV_VARS.length).toBeGreaterThan(
    MATRIX_BASE_DEPRECATED_ENV_VARS.length,
  );
});
