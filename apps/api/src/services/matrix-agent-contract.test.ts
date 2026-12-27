import { expect, test } from "bun:test";
import { createApp } from "../app";
import { createAssistantServiceFromEnv } from "./assistant-service";
import type { CatalogService } from "./catalog-service";
import {
  createEmbeddingProviderFromEnv,
  EMBEDDING_DIMENSIONS,
} from "./embedding-service";
import { createMatrixAgentHealthProbe } from "./health-service";
import {
  createMatrixAgentClient,
  MatrixAgentError,
} from "./matrix-agent-client";
import type { SearchService } from "./search-service";

const GATEWAY_TOKEN = "contract-gateway-token-0123456789";
const PERSONAL_TOKEN = "contract-personal-token-9876543210";

const sampleGpuHit = {
  type: "hardware" as const,
  recordId: crypto.randomUUID(),
  slug: "nvidia-b200-sxm",
  title: "NVIDIA B200 SXM",
  subtitle: "NVIDIA · Blackwell",
  summary: "180 GB HBM3e · 8000 GB/s bandwidth · 1000 W board power",
  href: "/hardware/nvidia-b200-sxm",
};

function makeStubCatalog(): CatalogService {
  return {
    listCatalogGpus: async () => [],
  } as unknown as CatalogService;
}

function makeStubSearch(): SearchService {
  return {
    async search(query) {
      return {
        query: query.q,
        items: [sampleGpuHit],
        total: 1,
        limit: query.limit,
        offset: query.offset,
      };
    },
  };
}

function createContractGatewayServer(options: {
  gatewayEnabled: boolean;
  hostLost?: boolean;
}) {
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      const reqId = req.headers.get("x-request-id") ?? crypto.randomUUID();
      if (url.pathname === "/health/ready") {
        if (options.hostLost) {
          return Response.json(
            { ok: false, gatewayEnabled: false, reason: "host_lost" },
            { status: 503 },
          );
        }
        return Response.json({
          ok: true,
          gatewayEnabled: options.gatewayEnabled,
        });
      }
      if (!options.gatewayEnabled) {
        return new Response("Not found", { status: 404 });
      }
      if (req.headers.get("authorization") !== `Bearer ${GATEWAY_TOKEN}`) {
        return Response.json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Unauthorized",
              requestId: reqId,
            },
          },
          { status: 401, headers: { "X-Request-Id": reqId } },
        );
      }
      if (url.pathname === "/v1/models") {
        return Response.json(
          {
            requestId: reqId,
            models: [
              {
                provider: "mlx-vlm",
                id: "mlx-community/gemma-contract",
                type: "chat",
                contextWindow: 32768,
                maxTokens: 2048,
                input: ["text"],
                reasoning: false,
                capabilities: {
                  streaming: true,
                  systemPrompt: true,
                  reasoning: false,
                  inputModalities: ["text"],
                  maxContextTokens: 32768,
                  maxOutputTokens: 2048,
                  local: true,
                },
              },
              {
                provider: "local-embedding",
                id: "mlx-community/embeddinggemma-2-8bit",
                type: "embedding",
                capabilities: {
                  streaming: false,
                  maxBatchSize: 256,
                  maxInputLength: 32768,
                  maxDimensions: 8192,
                  supportsDimensions: true,
                  local: true,
                },
              },
            ],
          },
          { headers: { "X-Request-Id": reqId } },
        );
      }
      if (url.pathname === "/v1/responses") {
        const body = (await req.json()) as {
          provider?: string;
          model: string;
          stream?: boolean;
        };
        if (body.provider === "openai-codex") {
          return Response.json(
            {
              error: {
                code: "PROVIDER_FORBIDDEN",
                message: "Subscription credentials are forbidden on gateway",
                requestId: reqId,
              },
            },
            { status: 403, headers: { "X-Request-Id": reqId } },
          );
        }
        if (
          body.provider !== "mlx-vlm" ||
          body.model !== "mlx-community/gemma-contract"
        ) {
          return Response.json(
            {
              error: {
                code: "MODEL_UNAVAILABLE",
                message: "Unsupported model",
                requestId: reqId,
              },
            },
            { status: 404, headers: { "X-Request-Id": reqId } },
          );
        }
        if (body.stream) {
          const encoder = new TextEncoder();
          const sse =
            `event: response.created\ndata: ${JSON.stringify({ id: "resp-contract-sse", requestId: reqId, provider: body.provider, model: body.model })}\n\n` +
            `event: response.delta\ndata: ${JSON.stringify({ id: "resp-contract-sse", delta: "NVIDIA B200 SXM features " })}\n\n` +
            `event: response.delta\ndata: ${JSON.stringify({ id: "resp-contract-sse", delta: "180 GB HBM3e [1]." })}\n\n` +
            `event: response.completed\ndata: ${JSON.stringify({
              id: "resp-contract-sse",
              requestId: reqId,
              provider: body.provider,
              model: body.model,
              text: "NVIDIA B200 SXM features 180 GB HBM3e [1].",
              stopReason: "stop",
              usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
            })}\n\n`;
          return new Response(encoder.encode(sse), {
            status: 200,
            headers: {
              "Content-Type": "text/event-stream; charset=utf-8",
              "X-Request-Id": reqId,
            },
          });
        }
        return Response.json(
          {
            id: "resp-contract-1",
            requestId: reqId,
            provider: body.provider,
            model: body.model,
            text: "NVIDIA B200 SXM features 180 GB HBM3e [1].",
            stopReason: "stop",
            usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
          },
          { headers: { "X-Request-Id": reqId } },
        );
      }
      if (url.pathname === "/v1/embeddings") {
        const body = (await req.json()) as {
          provider?: string;
          model: string;
          input: string[];
          dimensions?: number;
        };
        const dims = body.dimensions ?? EMBEDDING_DIMENSIONS;
        return Response.json(
          {
            requestId: reqId,
            provider: body.provider,
            model: body.model,
            dimensions: dims,
            normalized: true,
            data: body.input.map(() => {
              const vec = new Array<number>(dims).fill(0);
              vec[0] = 1;
              return vec;
            }),
            usage: {
              inputTokens: body.input.length * 4,
              outputTokens: 0,
              totalTokens: body.input.length * 4,
            },
          },
          { headers: { "X-Request-Id": reqId } },
        );
      }
      return new Response("Not found", { status: 404 });
    },
  });
}

test("Gateway contract covers all 8 API acceptance criteria end-to-end", async () => {
  const enabledServer = createContractGatewayServer({ gatewayEnabled: true });
  const disabledServer = createContractGatewayServer({ gatewayEnabled: false });
  const lostServer = createContractGatewayServer({
    gatewayEnabled: true,
    hostLost: true,
  });

  try {
    // 1. GET /health/ready (enabled / disabled / host_lost)
    const client = createMatrixAgentClient({
      baseUrl: enabledServer.url.href,
      token: GATEWAY_TOKEN,
    });
    expect(await client.checkHealth()).toMatchObject({
      reachable: true,
      ok: true,
      gatewayEnabled: true,
      status: "ok",
    });

    const disabledClient = createMatrixAgentClient({
      baseUrl: disabledServer.url.href,
      token: GATEWAY_TOKEN,
    });
    expect(await disabledClient.checkHealth()).toMatchObject({
      reachable: true,
      ok: true,
      gatewayEnabled: false,
      status: "disabled",
    });

    const lostClient = createMatrixAgentClient({
      baseUrl: lostServer.url.href,
      token: GATEWAY_TOKEN,
    });
    expect(await lostClient.checkHealth()).toMatchObject({
      reachable: true,
      ok: false,
      gatewayEnabled: false,
      status: "unavailable",
      reason: "host_lost",
    });

    // 2. GET /v1/models returns allowed models with capabilities and excludes openai-codex
    const catalog = await client.listModels({ requestId: "contract-models" });
    expect(catalog.requestId).toBe("contract-models");
    expect(catalog.models.some((m) => m.provider === "openai-codex")).toBe(
      false,
    );
    expect(
      (
        await client.checkModel({
          model: "mlx-vlm:mlx-community/gemma-contract",
          type: "chat",
          requireSystemPrompt: true,
          maxOutputTokens: 400,
        })
      ).available,
    ).toBe(true);
    expect(
      (
        await client.checkModel({
          model: "local-embedding:mlx-community/embeddinggemma-2-8bit",
          type: "embedding",
          dimensions: EMBEDDING_DIMENSIONS,
        })
      ).available,
    ).toBe(true);

    // 3. POST /v1/responses returns grounded text, requestId, and usage
    const resp = await client.createResponse({
      provider: "mlx-vlm",
      model: "mlx-community/gemma-contract",
      input: "What memory does B200 use?",
      requestId: "contract-resp",
    });
    expect(resp.requestId).toBe("contract-resp");
    expect(resp.text).toContain("180 GB HBM3e [1]");
    expect(resp.usage).toEqual({
      inputTokens: 20,
      outputTokens: 10,
      totalTokens: 30,
    });

    // 4. POST /v1/embeddings returns 768-dim vector, requestId, and usage
    const emb = await client.createEmbeddings({
      provider: "local-embedding",
      model: "mlx-community/embeddinggemma-2-8bit",
      input: ["NVIDIA B200"],
      dimensions: EMBEDDING_DIMENSIONS,
      requestId: "contract-emb",
    });
    expect(emb.requestId).toBe("contract-emb");
    expect(emb.dimensions).toBe(EMBEDDING_DIMENSIONS);
    expect(emb.data[0]).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(emb.usage).toEqual({
      inputTokens: 4,
      outputTokens: 0,
      totalTokens: 4,
    });

    // 5. Wrong token & personal token rejected with 401
    for (const badToken of ["wrong-token-123456", PERSONAL_TOKEN]) {
      const badClient = createMatrixAgentClient({
        baseUrl: enabledServer.url.href,
        token: badToken,
      });
      const err = await badClient
        .listModels()
        .catch((caught: unknown) => caught);
      expect(err).toBeInstanceOf(MatrixAgentError);
      expect((err as MatrixAgentError).status).toBe(401);
      expect((err as MatrixAgentError).code).toBe("UNAUTHORIZED");
    }

    // 6. Unconfigured gateway does not expose /v1/* (404)
    const disabledModelsErr = await disabledClient
      .listModels()
      .catch((caught: unknown) => caught);
    expect(disabledModelsErr).toBeInstanceOf(MatrixAgentError);
    expect((disabledModelsErr as MatrixAgentError).status).toBe(404);

    // 7. Unsupported model & forbidden subscription provider return explicit errors
    const forbiddenErr = await client
      .createResponse({
        provider: "openai-codex",
        model: "gpt-5-codex",
        input: "hi",
      })
      .catch((caught: unknown) => caught);
    expect(forbiddenErr).toBeInstanceOf(MatrixAgentError);
    expect((forbiddenErr as MatrixAgentError).status).toBe(403);
    expect((forbiddenErr as MatrixAgentError).code).toBe("PROVIDER_FORBIDDEN");

    const unsupportedErr = await client
      .createResponse({
        provider: "mlx-vlm",
        model: "does-not-exist",
        input: "hi",
      })
      .catch((caught: unknown) => caught);
    expect(unsupportedErr).toBeInstanceOf(MatrixAgentError);
    expect((unsupportedErr as MatrixAgentError).status).toBe(404);
    expect((unsupportedErr as MatrixAgentError).code).toBe("MODEL_UNAVAILABLE");

    // 7b. Matrix-Base assistant & embedding provider work through the gateway client
    const assistant = createAssistantServiceFromEnv({
      search: makeStubSearch(),
      client,
      env: { AI_MODEL: "mlx-vlm:mlx-community/gemma-contract" },
      onUsage: () => {},
    });
    const answer = await assistant.ask("B200 memory?", {
      requestId: "contract-ask-1",
    });
    expect(answer.grounded).toBe(true);
    expect(answer.citations).toHaveLength(1);

    // 7c. Streaming SSE through MatrixAgentClient.streamResponse and assistant.askStream
    const streamDeltas: string[] = [];
    let streamCompleted = false;
    for await (const event of assistant.askStream("B200 memory?", {
      requestId: "contract-stream-1",
    })) {
      if (event.event === "response.output_text.delta") {
        streamDeltas.push(event.data.delta);
      }
      if (event.event === "response.completed") {
        streamCompleted = true;
        expect(event.data.citationValidation?.valid).toBe(true);
      }
    }
    expect(streamDeltas.join("")).toBe(
      "NVIDIA B200 SXM features 180 GB HBM3e [1].",
    );
    expect(streamCompleted).toBe(true);

    const embProvider = createEmbeddingProviderFromEnv(
      {
        EMBEDDING_PROVIDER: "matrix-agent",
        AI_EMBEDDING_MODEL:
          "local-embedding:mlx-community/embeddinggemma-2-8bit",
      },
      { client },
    );
    expect(
      (await embProvider.embed(["B200"], { requestId: "contract-prov-1" }))[0],
    ).toHaveLength(EMBEDDING_DIMENSIONS);
  } finally {
    enabledServer.stop(true);
    disabledServer.stop(true);
    lostServer.stop(true);
  }

  // 8. Gateway offline: Matrix-Base degrades cleanly while catalog and keyword search stay 200
  const offlineClient = createMatrixAgentClient({
    baseUrl: `http://127.0.0.1:${enabledServer.port}`,
    token: GATEWAY_TOKEN,
  });
  const offlineAssistant = createAssistantServiceFromEnv({
    search: makeStubSearch(),
    client: offlineClient,
    env: { AI_MODEL: "mlx-vlm:mlx-community/gemma-contract" },
    onUsage: () => {},
  });
  const app = createApp(async () => true, {
    catalog: makeStubCatalog(),
    search: makeStubSearch(),
    assistant: offlineAssistant,
    dependencies: [
      { name: "postgresql", required: true, check: async () => true },
      createMatrixAgentHealthProbe(offlineClient, { timeoutMs: 1_000 }),
    ],
    rateLimit: { enabled: false },
  });

  const statusRes = await app.request("/api/v1/status");
  expect(statusRes.status).toBe(200);
  const statusBody = (await statusRes.json()) as {
    status: string;
    dependencies: Array<{ name: string; status: string }>;
  };
  expect(statusBody.status).toBe("degraded");
  expect(
    statusBody.dependencies.find((d) => d.name === "matrix-agent")?.status,
  ).toBe("unavailable");

  expect((await app.request("/api/v1/catalog/gpus")).status).toBe(200);
  expect((await app.request("/api/v1/search?q=B200")).status).toBe(200);

  const assistantRes = await app.request("/api/v1/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "What memory does B200 use?" }),
  });
  expect(assistantRes.status).toBe(503);
  expect((await assistantRes.json()).error.code).toBe("AI_UNAVAILABLE");

  const semanticRes = await app.request("/api/v1/search/semantic?q=B200");
  expect(semanticRes.status).toBe(503);
  expect((await semanticRes.json()).error.code).toBe("SEMANTIC_UNAVAILABLE");
});
