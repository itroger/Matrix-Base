import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createApp } from "./app";
import { createAssistantServiceFromEnv } from "./services/assistant-service";
import type { CatalogService } from "./services/catalog-service";
import {
  createEmbeddingProviderFromEnv,
  EMBEDDING_DIMENSIONS,
} from "./services/embedding-service";
import { createMatrixAgentHealthProbe } from "./services/health-service";
import {
  createMatrixAgentClient,
  MatrixAgentError,
  mapMatrixAgentErrorToServiceError,
  parseExplicitModel,
} from "./services/matrix-agent-client";
import type { SearchService } from "./services/search-service";

interface HarnessInfo {
  enabledUrl: string;
  disabledUrl: string;
  gatewayToken: string;
  personalToken: string;
  chatModel: string;
  embeddingModel: string;
  forbiddenModel: string;
  secretMarker: string;
}

function readArg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

const sampleHit = {
  type: "hardware" as const,
  recordId: "6893a11d-2e73-564b-8bbf-d7c00c2c0ebf",
  slug: "nvidia-b200-sxm",
  title: "NVIDIA B200 SXM",
  subtitle: "NVIDIA · Blackwell",
  summary: "180 GB HBM3e · 8000 GB/s bandwidth · 1000 W board power",
  href: "/hardware/nvidia-b200-sxm",
};

const stubCatalog = {
  listCatalogGpus: async () => [],
} as unknown as CatalogService;

const stubSearch: SearchService = {
  async search(query) {
    return {
      query: query.q,
      items: [sampleHit],
      total: 1,
      limit: query.limit,
      offset: query.offset,
    };
  },
};

async function runContractSuite(options: {
  enabledUrl: string;
  disabledUrl?: string;
  gatewayToken: string;
  personalToken?: string;
  chatModel?: string;
  embeddingModel?: string;
  forbiddenModel?: string;
  secretMarker?: string;
  requireLiveModels?: boolean;
}) {
  const client = createMatrixAgentClient({
    baseUrl: options.enabledUrl,
    token: options.gatewayToken,
  });

  // 1. Health check (enabled)
  const health = await client.checkHealth({ timeoutMs: 5_000 });
  assert.equal(health.reachable, true, "Gateway should be reachable");
  assert.equal(health.ok, true, "Gateway /health/ready should return ok: true");
  assert.equal(
    health.gatewayEnabled,
    true,
    "Gateway /health/ready should return gatewayEnabled: true",
  );
  assert.equal(health.status, "ok");
  console.log(
    `[PASS] GET /health/ready (enabled, latency=${health.latencyMs}ms)`,
  );

  // 2. Wrong token (and optional personal token) rejected
  const badTokens = ["invalid-gateway-token-0000"];
  if (options.personalToken) badTokens.push(options.personalToken);
  for (const badToken of badTokens) {
    const badClient = createMatrixAgentClient({
      baseUrl: options.enabledUrl,
      token: badToken,
    });
    const err = await badClient.listModels().catch((e: unknown) => e);
    assert.ok(err instanceof MatrixAgentError, "Expected MatrixAgentError");
    assert.equal(err.status, 401);
    assert.equal(err.code, "UNAUTHORIZED");
    assert.ok(err.requestId, "401 response must include requestId");
  }
  console.log("[PASS] Unauthorized / personal token rejected (401)");

  // 3. Unconfigured gateway does not mount /v1/*
  if (options.disabledUrl) {
    const disabledClient = createMatrixAgentClient({
      baseUrl: options.disabledUrl,
      token: options.gatewayToken,
    });
    const disabledHealth = await disabledClient.checkHealth();
    assert.equal(disabledHealth.status, "disabled");
    assert.equal(disabledHealth.gatewayEnabled, false);
    const err = await disabledClient.listModels().catch((e: unknown) => e);
    assert.ok(err instanceof MatrixAgentError);
    assert.equal(err.status, 404);
    console.log(
      "[PASS] Disabled gateway reports gatewayEnabled=false and returns 404 on /v1/*",
    );
  }

  // 4. Models listing, requestId, capabilities, and openai-codex exclusion
  const modelsReqId = `gw-models-${crypto.randomUUID().slice(0, 8)}`;
  const catalog = await client.listModels({
    requestId: modelsReqId,
    timeoutMs: 15_000,
  });
  assert.equal(catalog.requestId, modelsReqId);
  assert.equal(
    catalog.models.some((m) => m.provider === "openai-codex"),
    false,
    "Gateway /v1/models must never expose openai-codex",
  );
  console.log(
    `[PASS] GET /v1/models (${catalog.models.length} models, requestId=${catalog.requestId})`,
  );

  // 5. Forbidden subscription provider & unsupported model errors
  const forbiddenTarget = parseExplicitModel(
    options.forbiddenModel ?? "openai-codex:gpt-5-codex",
  );
  const forbiddenErr = await client
    .createResponse({
      provider: forbiddenTarget.provider,
      model: forbiddenTarget.model,
      input: "ping",
      requestId: `gw-forbid-${crypto.randomUUID().slice(0, 8)}`,
    })
    .catch((e: unknown) => e);
  assert.ok(forbiddenErr instanceof MatrixAgentError);
  assert.equal(forbiddenErr.status, 403);
  assert.equal(forbiddenErr.code, "PROVIDER_FORBIDDEN");
  assert.ok(forbiddenErr.requestId);

  const unsupportedErr = await client
    .createResponse({
      provider: "unsupported-provider",
      model: "non-existent",
      input: "ping",
      requestId: `gw-unsup-${crypto.randomUUID().slice(0, 8)}`,
    })
    .catch((e: unknown) => e);
  assert.ok(unsupportedErr instanceof MatrixAgentError);
  assert.ok([400, 404].includes(unsupportedErr.status));
  assert.ok(unsupportedErr.requestId);
  console.log(
    "[PASS] Forbidden provider (403) and unsupported provider/model rejected explicitly",
  );

  // 6. Real /v1/responses + Matrix-Base assistant pipeline
  if (options.chatModel) {
    const chatCheck = await client.checkModel({
      model: options.chatModel,
      type: "chat",
      requireSystemPrompt: true,
      maxOutputTokens: 256,
    });
    if (!chatCheck.available && !options.requireLiveModels) {
      console.log(`[SKIP] Chat model unavailable: ${chatCheck.reason}`);
    } else {
      assert.equal(chatCheck.available, true, chatCheck.reason);
      const assistantUsage: Array<{
        requestId?: string;
        inputTokens?: number;
        outputTokens?: number;
        totalTokens?: number;
      }> = [];
      const assistant = createAssistantServiceFromEnv({
        search: stubSearch,
        client,
        env: {
          AI_MODEL: options.chatModel,
          AI_MAX_OUTPUT_TOKENS: "256",
          AI_ASSISTANT_TIMEOUT_MS: "180000",
        },
        onUsage: (usage) => assistantUsage.push(usage),
      });
      const askReqId = `gw-ask-${crypto.randomUUID().slice(0, 8)}`;
      const answer = await assistant.ask(
        "What memory capacity and bandwidth does NVIDIA B200 SXM have? Answer briefly with citation.",
        { requestId: askReqId },
      );
      assert.equal(answer.grounded, true);
      assert.ok(answer.answer.length > 0);
      assert.ok(answer.answer.includes("[1]"));
      if (options.secretMarker) {
        assert.equal(
          answer.answer.includes(options.secretMarker),
          false,
          "Personal identity marker must never appear in gateway response",
        );
      }
      assert.equal(assistantUsage[0]?.requestId, askReqId);
      assert.ok((assistantUsage[0]?.totalTokens ?? 0) >= 0);
      console.log(
        `[PASS] POST /v1/responses + Assistant (${options.chatModel}, requestId=${askReqId}, tokens=${assistantUsage[0]?.totalTokens ?? 0})`,
      );

      // 6b. Streaming SSE /v1/responses + askStream
      const streamReqId = `gw-stream-${crypto.randomUUID().slice(0, 8)}`;
      const streamedDeltas: string[] = [];
      let streamCompleted = false;
      let modelFirstTokenMs: number | undefined;
      for await (const event of assistant.askStream(
        "What memory capacity and bandwidth does NVIDIA B200 SXM have? Answer briefly with citation.",
        { requestId: streamReqId },
      )) {
        if (event.event === "response.output_text.delta") {
          streamedDeltas.push(event.data.delta);
        }
        if (event.event === "response.completed") {
          streamCompleted = true;
          modelFirstTokenMs = event.data.metrics.modelFirstTokenMs;
          assert.equal(event.data.grounded, true);
          assert.equal(event.data.citationValidation?.valid, true);
        }
      }
      assert.equal(streamCompleted, true, "Streaming response must complete");
      assert.ok(streamedDeltas.join("").length > 0, "Expected streamed deltas");
      if (options.secretMarker) {
        assert.equal(
          streamedDeltas.join("").includes(options.secretMarker),
          false,
          "Personal identity marker must never leak in streamed gateway response",
        );
      }
      console.log(
        `[PASS] POST /v1/responses (stream=true) + askStream (${options.chatModel}, requestId=${streamReqId}, modelFirstTokenMs=${modelFirstTokenMs ?? "n/a"}, chunks=${streamedDeltas.length})`,
      );
    }
  }

  // 7. Real /v1/embeddings + Matrix-Base embedding provider pipeline
  if (options.embeddingModel) {
    const embCheck = await client.checkModel({
      model: options.embeddingModel,
      type: "embedding",
      dimensions: EMBEDDING_DIMENSIONS,
    });
    if (!embCheck.available && !options.requireLiveModels) {
      console.log(`[SKIP] Embedding model unavailable: ${embCheck.reason}`);
    } else {
      assert.equal(embCheck.available, true, embCheck.reason);
      const embReqId = `gw-emb-${crypto.randomUUID().slice(0, 8)}`;
      const target = parseExplicitModel(options.embeddingModel);
      const embResp = await client.createEmbeddings({
        provider: target.provider,
        model: target.model,
        input: ["NVIDIA B200 SXM HBM3e"],
        dimensions: EMBEDDING_DIMENSIONS,
        requestId: embReqId,
        timeoutMs: 60_000,
      });
      assert.equal(embResp.requestId, embReqId);
      assert.equal(embResp.dimensions, EMBEDDING_DIMENSIONS);
      assert.equal(embResp.data.length, 1);
      assert.equal(embResp.data[0]?.length, EMBEDDING_DIMENSIONS);
      assert.ok(embResp.usage, "Embedding response should return usage");

      const provider = createEmbeddingProviderFromEnv(
        {
          EMBEDDING_PROVIDER: "matrix-agent",
          AI_EMBEDDING_MODEL: options.embeddingModel,
        },
        { client },
      );
      const vectors = await provider.embed(["矩阵库测试"], {
        requestId: `${embReqId}-prov`,
      });
      assert.equal(vectors[0]?.length, EMBEDDING_DIMENSIONS);
      console.log(
        `[PASS] POST /v1/embeddings (${options.embeddingModel}, dims=${embResp.dimensions}, normalized=${embResp.normalized}, usageTotal=${embResp.usage.totalTokens}, requestId=${embResp.requestId})`,
      );
    }
  }

  // 8. Matrix-Base status with live gateway vs offline gateway
  const liveApp = createApp(async () => true, {
    catalog: stubCatalog,
    search: stubSearch,
    dependencies: [
      { name: "postgresql", required: true, check: async () => true },
      createMatrixAgentHealthProbe(client, { timeoutMs: 2_000 }),
    ],
    rateLimit: { enabled: false },
  });
  const liveStatus = (await (
    await liveApp.request("/api/v1/status")
  ).json()) as {
    status: string;
    dependencies: Array<{ name: string; status: string }>;
  };
  assert.equal(liveStatus.status, "ok");
  assert.equal(
    liveStatus.dependencies.find((d) => d.name === "matrix-agent")?.status,
    "ok",
  );

  // Use an ephemeral server closed immediately to guarantee an unreachable port.
  const closedServer = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response("bye"),
  });
  const deadPort = closedServer.port;
  closedServer.stop(true);
  const offlineClient = createMatrixAgentClient({
    baseUrl: `http://127.0.0.1:${deadPort}`,
    token: options.gatewayToken,
  });
  const degradedApp = createApp(async () => true, {
    catalog: stubCatalog,
    search: stubSearch,
    assistant: createAssistantServiceFromEnv({
      search: stubSearch,
      client: offlineClient,
      env: { AI_MODEL: options.chatModel ?? "mlx-vlm:offline-test" },
      onUsage: () => {},
    }),
    dependencies: [
      { name: "postgresql", required: true, check: async () => true },
      createMatrixAgentHealthProbe(offlineClient, { timeoutMs: 1_000 }),
    ],
    rateLimit: { enabled: false },
  });
  const degradedStatus = (await (
    await degradedApp.request("/api/v1/status")
  ).json()) as { status: string };
  assert.equal(degradedStatus.status, "degraded");
  assert.equal((await degradedApp.request("/api/v1/catalog/gpus")).status, 200);
  assert.equal(
    (await degradedApp.request("/api/v1/search?q=B200")).status,
    200,
  );
  const failClosedRes = await degradedApp.request("/api/v1/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "B200?" }),
  });
  assert.equal(failClosedRes.status, 503);
  const failClosedBody = (await failClosedRes.json()) as {
    error?: { code?: string };
  };
  assert.equal(failClosedBody.error?.code, "AI_UNAVAILABLE");

  const semanticDegradedApp = createApp(async () => true, {
    catalog: stubCatalog,
    search: stubSearch,
    semanticSearch: {
      search: async () => {
        const provider = createEmbeddingProviderFromEnv(
          {
            EMBEDDING_PROVIDER: "matrix-agent",
            AI_EMBEDDING_MODEL:
              options.embeddingModel ??
              "local-embedding:mlx-community/embeddinggemma-2-8bit",
          },
          { client: offlineClient },
        );
        try {
          await provider.embed(["B200"]);
        } catch (error) {
          throw mapMatrixAgentErrorToServiceError(error, "semantic");
        }
        throw new Error("Expected offline embedding provider to fail");
      },
    },
    rateLimit: { enabled: false },
  });
  const semanticFailRes = await semanticDegradedApp.request(
    "/api/v1/search/semantic?q=B200",
  );
  assert.equal(semanticFailRes.status, 503);
  const semanticFailBody = (await semanticFailRes.json()) as {
    error?: { code?: string };
  };
  assert.equal(semanticFailBody.error?.code, "SEMANTIC_UNAVAILABLE");
  console.log(
    "[PASS] Matrix-Base status ok when gateway online, degraded + catalog/search 200 + assistant/semantic 503 when offline",
  );
}

async function runCrossRepoMode() {
  const agentDir = resolve(
    process.cwd(),
    readArg("--matrix-agent-dir") ?? "../Matrix-Agent",
  );
  const harnessPath = resolve(
    agentDir,
    "apps/agent/test/helpers/gateway-contract-harness.ts",
  );
  const child = Bun.spawn(["bun", harnessPath], {
    cwd: agentDir,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      NO_PROXY: "127.0.0.1,localhost",
    },
  });
  try {
    const reader = child.stdout.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let line = "";
    const startupTimer = setTimeout(() => {
      void reader.cancel().catch(() => undefined);
    }, 15_000);
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const newline = buffer.indexOf("\n");
        if (newline >= 0) {
          line = buffer.slice(0, newline).trim();
          break;
        }
      }
    } finally {
      clearTimeout(startupTimer);
      reader.releaseLock();
    }
    if (!line) {
      const stderrText = await new Response(child.stderr).text();
      throw new Error(
        `Matrix-Agent contract harness failed to start: ${stderrText}`,
      );
    }
    const info = JSON.parse(line) as HarnessInfo;
    await runContractSuite({
      enabledUrl: info.enabledUrl,
      disabledUrl: info.disabledUrl,
      gatewayToken: info.gatewayToken,
      personalToken: info.personalToken,
      chatModel: info.chatModel,
      embeddingModel: info.embeddingModel,
      forbiddenModel: info.forbiddenModel,
      secretMarker: info.secretMarker,
      requireLiveModels: true,
    });
    console.log("Cross-repo Matrix-Agent gateway contract PASSED");
  } finally {
    child.kill("SIGTERM");
    await child.exited;
  }
}

async function main() {
  if (hasFlag("--cross-repo")) {
    await runCrossRepoMode();
    return;
  }
  const url = readArg("--url") ?? Bun.env.MATRIX_AGENT_URL?.trim();
  const token = readArg("--token") ?? Bun.env.MATRIX_AGENT_TOKEN?.trim();
  if (!url || !token) {
    throw new Error(
      "Usage: bun run gateway:verify -- --cross-repo | --url <origin> --token <token> [--chat-model provider:model] [--embedding-model provider:model] [--require-live-models]",
    );
  }
  await runContractSuite({
    enabledUrl: url,
    gatewayToken: token,
    ...(readArg("--chat-model") ? { chatModel: readArg("--chat-model") } : {}),
    ...(readArg("--embedding-model")
      ? { embeddingModel: readArg("--embedding-model") }
      : {}),
    requireLiveModels: hasFlag("--require-live-models"),
  });
  console.log("Live Matrix-Agent gateway contract PASSED");
}

await main();
