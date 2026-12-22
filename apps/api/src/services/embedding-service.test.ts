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
  expect(
    createEmbeddingProviderFromEnv({ EMBEDDING_PROVIDER: "local" }).name,
  ).toContain("local-hash");
  expect(() =>
    createEmbeddingProviderFromEnv({ EMBEDDING_PROVIDER: "ai-sdk" }),
  ).toThrow(/AI_EMBEDDING_API_KEY/);
  expect(() =>
    createEmbeddingProviderFromEnv({ EMBEDDING_PROVIDER: "unknown" }),
  ).toThrow(/Unsupported EMBEDDING_PROVIDER/);
  const aiSdk = createEmbeddingProviderFromEnv({
    EMBEDDING_PROVIDER: "ai-sdk",
    AI_EMBEDDING_API_KEY: "test-key",
    AI_EMBEDDING_MODEL: "text-embedding-3-small",
  });
  expect(aiSdk.name).toBe(
    `ai-sdk:text-embedding-3-small:${EMBEDDING_DIMENSIONS}`,
  );
  expect(aiSdk.productionReady).toBe(true);
});

test("Matrix-Agent isolates credentials and rejects model changes and zero vectors", async () => {
  let model = "mlx-community/embeddinggemma-2-8bit";
  let valid = true;
  const requests: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      requests.push(`${path} ${request.headers.get("authorization")}`);
      if (path === "/v1/models")
        return Response.json({ data: [{ id: model }] });
      const embedding = Array(EMBEDDING_DIMENSIONS).fill(0);
      if (valid) embedding[0] = 1;
      return Response.json({ data: [{ index: 0, embedding }] });
    },
  });
  try {
    const provider = createEmbeddingProviderFromEnv({
      EMBEDDING_PROVIDER: "matrix-agent",
      AI_EMBEDDING_BASE_URL: new URL("/v1/", server.url).href,
      AI_API_KEY: "unused",
    });
    expect((await provider.embed(["显存"]))[0]).toHaveLength(
      EMBEDDING_DIMENSIONS,
    );
    expect(requests).toEqual([
      "/v1/models Bearer local-mlx",
      "/v1/embeddings Bearer local-mlx",
    ]);
    valid = false;
    await expect(provider.embed(["GPU"])).rejects.toThrow(
      /Invalid Matrix-Agent/,
    );
    model = "different-model";
    await expect(provider.embed(["GPU"])).rejects.toThrow(/not serving/);
    expect(requests.at(-1)).toContain("/models");
  } finally {
    server.stop(true);
  }
});
