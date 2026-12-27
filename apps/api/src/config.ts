const PLACEHOLDER_MARKERS = [
  "CHANGE_ME",
  "change-in-production",
  "matrix-base-local-development",
  "replace-with-service-token",
  "REPLACE_PROVIDER",
  "REPLACE_CHAT_MODEL",
  "REPLACE_EMBEDDING_MODEL",
];

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return false;
  return PLACEHOLDER_MARKERS.some((marker) => value.includes(marker));
}

/**
 * Fail fast when a production process would start with development defaults or
 * unpopulated template secrets. Development and test environments are unchanged.
 */
export function assertProductionConfig(
  env: Record<string, string | undefined> = Bun.env,
): void {
  if (env.NODE_ENV !== "production") return;
  const problems: string[] = [];

  for (const key of [
    "DATABASE_URL",
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "MEILI_MASTER_KEY",
    "MATRIX_AGENT_TOKEN",
    "AI_MODEL",
    "AI_EMBEDDING_MODEL",
    "INGESTION_TOKEN",
    "REVIEWER_TOKENS",
  ]) {
    if (isPlaceholder(env[key])) {
      problems.push(`${key} still contains a template placeholder`);
    }
  }

  if (!env.DATABASE_URL) {
    problems.push("DATABASE_URL is required in production");
  }
  const authSecret = env.BETTER_AUTH_SECRET?.trim();
  if (!authSecret || authSecret.length < 32) {
    problems.push("BETTER_AUTH_SECRET must be at least 32 characters");
  }
  if (!env.BETTER_AUTH_URL?.trim()) {
    problems.push("BETTER_AUTH_URL is required in production");
  }
  if (env.MEILI_URL && !env.MEILI_MASTER_KEY?.trim()) {
    problems.push("MEILI_MASTER_KEY is required when MEILI_URL is configured");
  }
  if (env.MATRIX_AGENT_URL && !env.MATRIX_AGENT_TOKEN?.trim()) {
    problems.push(
      "MATRIX_AGENT_TOKEN is required when MATRIX_AGENT_URL is configured",
    );
  }
  const embeddingProvider = env.EMBEDDING_PROVIDER?.trim().toLowerCase();
  if (embeddingProvider !== "matrix-agent") {
    problems.push(
      "EMBEDDING_PROVIDER=matrix-agent is required in production (offline hashing is development/test only)",
    );
  }
  if (!env.MATRIX_AGENT_URL?.trim()) {
    problems.push("MATRIX_AGENT_URL is required in production");
  }
  if (!env.AI_EMBEDDING_MODEL?.trim()) {
    problems.push("AI_EMBEDDING_MODEL is required in production");
  }

  if (problems.length > 0) {
    throw new Error(`Invalid production configuration: ${problems.join("; ")}`);
  }
}
