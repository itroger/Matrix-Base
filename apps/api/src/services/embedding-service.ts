import { createOpenAI } from "@ai-sdk/openai";
import { SEMANTIC_EMBEDDING_DIMENSIONS } from "@matrixbase/database";
import { embedMany } from "ai";

export const EMBEDDING_DIMENSIONS = SEMANTIC_EMBEDDING_DIMENSIONS;

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  /** False for the offline hashing fallback; production gates require true. */
  readonly productionReady: boolean;
  embed(texts: string[]): Promise<number[][]>;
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
 * production deployments should configure the Vercel AI SDK embedding provider.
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

export function createAiSdkEmbeddingProvider(options: {
  apiKey: string;
  baseURL?: string;
  model: string;
  dimensions?: number;
}): EmbeddingProvider {
  const dimensions = options.dimensions ?? EMBEDDING_DIMENSIONS;
  const provider = createOpenAI({
    apiKey: options.apiKey,
    ...(options.baseURL ? { baseURL: options.baseURL } : {}),
  });
  const model = provider.embedding(options.model);
  return {
    name: `ai-sdk:${options.model}:${dimensions}`,
    dimensions,
    productionReady: true,
    async embed(texts) {
      if (texts.length === 0) return [];
      const { embeddings } = await embedMany({
        model,
        values: texts,
        dimensions,
      });
      for (const embedding of embeddings) {
        if (embedding.length !== dimensions) {
          throw new Error(
            `Embedding model returned ${embedding.length} dimensions; expected ${dimensions}`,
          );
        }
      }
      return embeddings;
    },
  };
}

export function createEmbeddingProviderFromEnv(
  env: Record<string, string | undefined> = Bun.env,
): EmbeddingProvider {
  const choice = (env.EMBEDDING_PROVIDER ?? "local").trim().toLowerCase();
  if (choice === "local") {
    return createLocalHashEmbeddingProvider();
  }
  if (choice === "ai-sdk" || choice === "openai") {
    const apiKey =
      env.AI_EMBEDDING_API_KEY ?? env.AI_API_KEY ?? env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "EMBEDDING_PROVIDER=ai-sdk requires AI_EMBEDDING_API_KEY, AI_API_KEY, or OPENAI_API_KEY",
      );
    }
    return createAiSdkEmbeddingProvider({
      apiKey,
      ...(env.AI_BASE_URL ? { baseURL: env.AI_BASE_URL } : {}),
      model: env.AI_EMBEDDING_MODEL ?? "text-embedding-3-small",
      dimensions: EMBEDDING_DIMENSIONS,
    });
  }
  throw new Error(`Unsupported EMBEDDING_PROVIDER: ${choice}`);
}
