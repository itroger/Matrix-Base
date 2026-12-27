export const MATRIX_BASE_DEPRECATED_ENV_VARS = [
  "AI_API_KEY",
  "AI_EMBEDDING_API_KEY",
  "AI_PROVIDER",
  "AI_BASE_URL",
] as const;

export const DEPRECATED_AI_ENV_VARS = [
  ...MATRIX_BASE_DEPRECATED_ENV_VARS,
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "ANTHROPIC_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
] as const;

export function findDeprecatedAiEnvVars(
  env: Record<string, string | undefined> = Bun.env,
  options: { includeVendorKeys?: boolean } = {},
): string[] {
  const candidates = options.includeVendorKeys
    ? DEPRECATED_AI_ENV_VARS
    : MATRIX_BASE_DEPRECATED_ENV_VARS;
  return candidates.filter((name) => {
    const value = env[name];
    return typeof value === "string" && value.trim().length > 0;
  });
}

export interface AiRuntimeConfig {
  maxOutputTokens: number;
  inputCostPer1M: number;
  outputCostPer1M: number;
  assistantRateLimitPerMinute: number;
  pricingConfigured: boolean;
}

function parsePositiveInt(
  raw: string | undefined,
  name: string,
  fallback: number,
): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function parseNonNegativeNumber(
  raw: string | undefined,
  name: string,
  fallback: number,
): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return parsed;
}

export function resolveAiRuntimeConfig(
  env: Record<string, string | undefined> = Bun.env,
): AiRuntimeConfig {
  const pricingConfigured =
    env.AI_INPUT_COST_PER_1M_TOKENS !== undefined &&
    env.AI_INPUT_COST_PER_1M_TOKENS.trim() !== "" &&
    env.AI_OUTPUT_COST_PER_1M_TOKENS !== undefined &&
    env.AI_OUTPUT_COST_PER_1M_TOKENS.trim() !== "";
  return {
    maxOutputTokens: parsePositiveInt(
      env.AI_MAX_OUTPUT_TOKENS,
      "AI_MAX_OUTPUT_TOKENS",
      400,
    ),
    inputCostPer1M: parseNonNegativeNumber(
      env.AI_INPUT_COST_PER_1M_TOKENS,
      "AI_INPUT_COST_PER_1M_TOKENS",
      0,
    ),
    outputCostPer1M: parseNonNegativeNumber(
      env.AI_OUTPUT_COST_PER_1M_TOKENS,
      "AI_OUTPUT_COST_PER_1M_TOKENS",
      0,
    ),
    assistantRateLimitPerMinute: parsePositiveInt(
      env.RATE_LIMIT_ASSISTANT_MAX,
      "RATE_LIMIT_ASSISTANT_MAX",
      20,
    ),
    pricingConfigured,
  };
}

export function estimateAiCostUsd(
  usage: { inputTokens?: number; outputTokens?: number },
  pricing: { inputCostPer1M: number; outputCostPer1M: number },
): number {
  const inputTokens = usage.inputTokens ?? 0;
  const outputTokens = usage.outputTokens ?? 0;
  const cost =
    (inputTokens * pricing.inputCostPer1M +
      outputTokens * pricing.outputCostPer1M) /
    1_000_000;
  return Number(cost.toFixed(8));
}
