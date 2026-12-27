import { expect, test } from "bun:test";
import {
  createEmbeddingProviderFromEnv,
  createLocalHashEmbeddingProvider,
  EMBEDDING_DIMENSIONS,
} from "./embedding-service";

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    const x = a[index] ?? 0;
    const y = b[index] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  return dot / Math.sqrt(normA * normB);
}

test("local embedding provider is deterministic, normalized, and lexical", async () => {
  const provider = createLocalHashEmbeddingProvider();
  const [a, b, c] = await provider.embed([
    "NVIDIA Blackwell B200 GPU memory",
    "Blackwell B200 memory bandwidth",
    "AMD Radeon graphics card",
  ]);
  expect(a).toBeDefined();
  expect(b).toBeDefined();
  expect(c).toBeDefined();
  expect(a?.length).toBe(EMBEDDING_DIMENSIONS);
  expect(b?.length).toBe(EMBEDDING_DIMENSIONS);
  const norm = Math.sqrt(
    (a ?? []).reduce((sum, value) => sum + value * value, 0),
  );
  expect(Math.abs(norm - 1)).toBeLessThan(1e-9);
  expect(cosine(a ?? [], b ?? [])).toBeGreaterThan(cosine(a ?? [], c ?? []));

  const again = await provider.embed(["NVIDIA Blackwell B200 GPU memory"]);
  expect(again[0]).toEqual(a);
});

test("embedding provider selection fails closed for invalid configuration", () => {
  expect(createEmbeddingProviderFromEnv({}).name).toContain("local-hash");
  expect(createEmbeddingProviderFromEnv({}).productionReady).toBe(false);
  expect(() =>
    createEmbeddingProviderFromEnv({
      NODE_ENV: "production",
      EMBEDDING_PROVIDER: "local",
    }),
  ).toThrow(/EMBEDDING_PROVIDER=matrix-agent is required in production/);
  expect(
    createEmbeddingProviderFromEnv({ EMBEDDING_PROVIDER: "local" }).name,
  ).toContain("local-hash");
  expect(() =>
    createEmbeddingProviderFromEnv({ EMBEDDING_PROVIDER: "matrix-agent" }),
  ).toThrow(/MATRIX_AGENT_URL/);
  expect(() =>
    createEmbeddingProviderFromEnv({ EMBEDDING_PROVIDER: "ai-sdk" }),
  ).toThrow(/Unsupported EMBEDDING_PROVIDER/);
  expect(() =>
    createEmbeddingProviderFromEnv({ EMBEDDING_PROVIDER: "unknown" }),
  ).toThrow(/Unsupported EMBEDDING_PROVIDER/);
  const gateway = createEmbeddingProviderFromEnv({
    EMBEDDING_PROVIDER: "matrix-agent",
    MATRIX_AGENT_URL: "http://127.0.0.1:8787",
    MATRIX_AGENT_TOKEN: "gateway-secret-token",
    AI_EMBEDDING_MODEL: "openai:text-embedding-3-small",
  });
  expect(gateway.name).toBe(
    `matrix-agent:openai:text-embedding-3-small:${EMBEDDING_DIMENSIONS}`,
  );
  expect(gateway.productionReady).toBe(true);
  expect(gateway.fallbackMinSimilarity).toBeUndefined();

  const defaultLocal = createEmbeddingProviderFromEnv({
    EMBEDDING_PROVIDER: "matrix-agent",
    MATRIX_AGENT_URL: "http://127.0.0.1:8787",
    MATRIX_AGENT_TOKEN: "gateway-secret-token",
  });
  expect(defaultLocal.name).toBe(
    `matrix-agent:local-embedding:mlx-community/embeddinggemma-2-8bit:${EMBEDDING_DIMENSIONS}`,
  );
  expect(defaultLocal.fallbackMinSimilarity).toBe(0.72);
});

test("Matrix-Agent embedding provider calls /v1/embeddings and propagates failures", async () => {
  let mode: "ok" | "unavailable" | "zero" | "bad-dim" = "ok";
  const requests: Array<{
    path: string;
    auth: string | null;
    body: Record<string, unknown>;
  }> = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      const body = (await request.json()) as Record<string, unknown>;
      requests.push({
        path,
        auth: request.headers.get("authorization"),
        body,
      });
      if (mode === "unavailable") {
        return Response.json(
          { error: { code: "EMBEDDING_UNAVAILABLE", message: "offline" } },
          { status: 503 },
        );
      }
      const dims = mode === "bad-dim" ? 4 : EMBEDDING_DIMENSIONS;
      const embedding = Array(dims).fill(0);
      if (mode !== "zero") embedding[0] = 1;
      return Response.json({
        provider: body.provider,
        model: body.model,
        dimensions: dims,
        normalized: true,
        data: [embedding],
      });
    },
  });
  try {
    const provider = createEmbeddingProviderFromEnv({
      EMBEDDING_PROVIDER: "matrix-agent",
      MATRIX_AGENT_URL: server.url.href,
      MATRIX_AGENT_TOKEN: "gateway-secret-token",
    });
    expect((await provider.embed(["显存"]))[0]).toHaveLength(
      EMBEDDING_DIMENSIONS,
    );
    expect(requests[0]).toEqual({
      path: "/v1/embeddings",
      auth: "Bearer gateway-secret-token",
      body: {
        provider: "local-embedding",
        model: "mlx-community/embeddinggemma-2-8bit",
        input: ["显存"],
        dimensions: EMBEDDING_DIMENSIONS,
      },
    });

    mode = "zero";
    await expect(provider.embed(["GPU"])).rejects.toThrow(/all zeros/);

    mode = "bad-dim";
    await expect(provider.embed(["GPU"])).rejects.toThrow(/dimensions/);

    mode = "unavailable";
    await expect(provider.embed(["GPU"])).rejects.toThrow(/offline/);
  } finally {
    server.stop(true);
  }
});

test("Matrix-Agent embedding provider splits batches larger than 256 items", async () => {
  const batchSizes: number[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const body = (await request.json()) as {
        provider: string;
        model: string;
        input: string[];
      };
      batchSizes.push(body.input.length);
      return Response.json({
        provider: body.provider,
        model: body.model,
        dimensions: EMBEDDING_DIMENSIONS,
        normalized: true,
        data: body.input.map((item) => {
          const vec = Array(EMBEDDING_DIMENSIONS).fill(0);
          vec[0] = Number(item) + 1;
          return vec;
        }),
      });
    },
  });
  try {
    const provider = createEmbeddingProviderFromEnv({
      EMBEDDING_PROVIDER: "matrix-agent",
      MATRIX_AGENT_URL: server.url.href,
      MATRIX_AGENT_TOKEN: "gateway-secret-token",
    });
    const inputs = Array.from({ length: 300 }, (_, i) => String(i));
    const vectors = await provider.embed(inputs);
    expect(batchSizes).toEqual([256, 44]);
    expect(vectors).toHaveLength(300);
    expect(vectors[0]?.[0]).toBe(1);
    expect(vectors[299]?.[0]).toBe(300);
  } finally {
    server.stop(true);
  }
});
