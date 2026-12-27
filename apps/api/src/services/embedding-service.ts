import { SEMANTIC_EMBEDDING_DIMENSIONS } from "@matrix-base/database";
import {
  createMatrixAgentClient,
  type MatrixAgentClient,
  parseExplicitModel,
  resolveMatrixAgentConfig,
} from "./matrix-agent-client";

export const EMBEDDING_DIMENSIONS = SEMANTIC_EMBEDDING_DIMENSIONS;

export interface EmbeddingCallOptions {
  signal?: AbortSignal;
  requestId?: string;
}

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  /** False for the offline hashing fallback; production gates require true. */
  readonly productionReady: boolean;
  readonly fallbackMinSimilarity?: number;
  embed(texts: string[], options?: EmbeddingCallOptions): Promise<number[][]>;
}

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Deterministic offline hashing embedding provider used for local development,
 * CI and tests. It captures token/unigram/bigram overlap in a fixed-size vector;
 * production deployments should configure EMBEDDING_PROVIDER=matrix-agent.
 */
export function createLocalHashEmbeddingProvider(
  dimensions = EMBEDDING_DIMENSIONS,
): EmbeddingProvider {
  return {
    name: `local-hash-v1-${dimensions}`,
    dimensions,
    productionReady: false,
    async embed(texts) {
      return texts.map((text) => {
        const vector = new Float64Array(dimensions);
        const tokens = text
          .toLowerCase()
          .normalize("NFKC")
          .split(/[^\p{L}\p{N}]+/u)
          .filter((token) => token.length > 1);
        const features: [string, number][] = [];
        for (const token of tokens) {
          features.push([`t:${token}`, 1]);
        }
        for (let index = 0; index < tokens.length - 1; index += 1) {
          features.push([`b:${tokens[index]} ${tokens[index + 1]}`, 0.5]);
        }
        if (features.length === 0 && text.trim()) {
          features.push([`s:${text.trim().toLowerCase()}`, 1]);
        }
        for (const [feature, weight] of features) {
          const bucket = fnv1a(feature) % dimensions;
          const sign = (fnv1a(`sign:${feature}`) & 1) === 0 ? 1 : -1;
          vector[bucket] = (vector[bucket] ?? 0) + sign * weight;
        }
        let norm = 0;
        for (let index = 0; index < dimensions; index += 1) {
          const value = vector[index] ?? 0;
          norm += value * value;
        }
        if (norm === 0) {
          vector[0] = 1;
          return Array.from(vector);
        }
        const scale = 1 / Math.sqrt(norm);
        return Array.from(vector, (value) => value * scale);
      });
    },
  };
}

const MAX_EMBEDDING_BATCH = 256;

export function createMatrixAgentEmbeddingProvider(options: {
  client: MatrixAgentClient;
  model: string;
  dimensions?: number;
  fallbackMinSimilarity?: number;
}): EmbeddingProvider {
  const target = parseExplicitModel(options.model);
  const dimensions = options.dimensions ?? EMBEDDING_DIMENSIONS;
  return {
    name: `matrix-agent:${target.provider}:${target.model}:${dimensions}`,
    dimensions,
    productionReady: true,
    ...(options.fallbackMinSimilarity !== undefined
      ? { fallbackMinSimilarity: options.fallbackMinSimilarity }
      : {}),
    async embed(texts, callOptions) {
      if (texts.length === 0) return [];
      const vectors: number[][] = [];
      for (let start = 0; start < texts.length; start += MAX_EMBEDDING_BATCH) {
        const chunk = texts.slice(start, start + MAX_EMBEDDING_BATCH);
        const result = await options.client.createEmbeddings({
          provider: target.provider,
          model: target.model,
          input: chunk,
          dimensions,
          timeoutMs: chunk.length === 1 ? 10_000 : 120_000,
          ...(callOptions?.signal ? { signal: callOptions.signal } : {}),
          ...(callOptions?.requestId
            ? { requestId: callOptions.requestId }
            : {}),
        });
        vectors.push(...result.data);
      }
      return vectors;
    },
  };
}

export function createEmbeddingProviderFromEnv(
  env: Record<string, string | undefined> = Bun.env,
  options: { client?: MatrixAgentClient } = {},
): EmbeddingProvider {
  const choice = (env.EMBEDDING_PROVIDER ?? "local").trim().toLowerCase();
  if (choice === "local") {
    if (env.NODE_ENV === "production") {
      throw new Error(
        "EMBEDDING_PROVIDER=matrix-agent is required in production; offline hashing is development/test only",
      );
    }
    return createLocalHashEmbeddingProvider();
  }
  if (choice === "matrix-agent") {
    let client = options.client;
    if (!client) {
      const agentConfig = resolveMatrixAgentConfig(env);
      if (!agentConfig) {
        throw new Error(
          "EMBEDDING_PROVIDER=matrix-agent requires MATRIX_AGENT_URL and MATRIX_AGENT_TOKEN",
        );
      }
      client = createMatrixAgentClient(agentConfig);
    }
    const defaultModel = "local-embedding:mlx-community/embeddinggemma-2-8bit";
    const model = env.AI_EMBEDDING_MODEL?.trim() || defaultModel;
    return createMatrixAgentEmbeddingProvider({
      client,
      model,
      dimensions: EMBEDDING_DIMENSIONS,
      ...(model === defaultModel ? { fallbackMinSimilarity: 0.72 } : {}),
    });
  }
  throw new Error(`Unsupported EMBEDDING_PROVIDER: ${choice}`);
}
