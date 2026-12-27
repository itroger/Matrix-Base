import assert from "node:assert/strict";
import { proxyToApi } from "../../web/lib/proxy";
import { createApp } from "./app";
import { createAssistantServiceFromEnv } from "./services/assistant-service";
import { createMatrixAgentClient } from "./services/matrix-agent-client";
import type { SearchService } from "./services/search-service";

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

function parseSseBlock(block: string): { event: string; data: unknown } | null {
  const trimmed = block.trim();
  if (!trimmed) return null;
  let event = "message";
  const dataLines: string[] = [];
  for (const line of trimmed.split("\n")) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
  }
  if (dataLines.length === 0) return null;
  return { event, data: JSON.parse(dataLines.join("\n")) };
}

async function readSse(
  response: Response,
  onEvent: (event: string, data: unknown, receivedAtMs: number) => void,
) {
  const reader = response.body?.getReader();
  assert.ok(reader, "Expected streaming body");
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    while (true) {
      const idx = buffer.indexOf("\n\n");
      if (idx === -1) break;
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const frame = parseSseBlock(block);
      if (frame) onEvent(frame.event, frame.data, performance.now());
    }
  }
  if (buffer.trim()) {
    const frame = parseSseBlock(buffer);
    if (frame) onEvent(frame.event, frame.data, performance.now());
  }
}

const TOKEN = "verify-streaming-gateway-token-012345";
const MODEL_TTFT_MS = 50;
const sampleHit = {
  type: "hardware" as const,
  recordId: "6893a11d-2e73-564b-8bbf-d7c00c2c0ebf",
  slug: "nvidia-b200-sxm",
  title: "NVIDIA B200 SXM",
  subtitle: "NVIDIA · Blackwell",
  summary: "180 GB HBM3e · 8000 GB/s bandwidth · 1000 W board power",
  href: "/hardware/nvidia-b200-sxm",
};

const search: SearchService = {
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

const gatewayEmitTimes = new Map<string, number>();
let activeUpstream = 0;
let lastAbortAtMs = 0;
let seenMultiTurnMessages = 0;
const encoder = new TextEncoder();

const gatewayServer = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/health/ready") {
      return Response.json({ ok: true, gatewayEnabled: true });
    }
    if (url.pathname !== "/v1/responses") {
      return new Response("Not found", { status: 404 });
    }
    const reqId = request.headers.get("x-request-id") ?? crypto.randomUUID();
    return (async () => {
      const body = (await request.json()) as {
        input?: string;
        messages?: Array<{ role: string; content: string }>;
        stream?: boolean;
      };
      const promptText = body.input ?? body.messages?.at(-1)?.content ?? "";
      if (body.messages && body.messages.length >= 3) {
        seenMultiTurnMessages = body.messages.length;
      }

      const modeMatch = /\[MODE:([a-z0-9-]+)\]/i.exec(promptText);
      const mode = modeMatch?.[1] ?? "latency";

      activeUpstream += 1;
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        activeUpstream = Math.max(0, activeUpstream - 1);
      };
      request.signal.addEventListener("abort", () => {
        lastAbortAtMs = performance.now();
        release();
      });

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const safeEnqueue = (chunk: Uint8Array) => {
            if (request.signal.aborted) return false;
            try {
              controller.enqueue(chunk);
              return true;
            } catch {
              return false;
            }
          };
          try {
            safeEnqueue(
              encoder.encode(
                `event: response.created\ndata: ${JSON.stringify({ id: reqId, requestId: reqId, provider: "mlx-vlm", model: "gemma-bench" })}\n\n`,
              ),
            );
            if (mode === "pause") {
              safeEnqueue(
                encoder.encode(
                  `event: response.delta\ndata: ${JSON.stringify({ id: reqId, delta: "开始输出 " })}\n\n`,
                ),
              );
              await new Promise<void>((resolve) => {
                const timer = setTimeout(resolve, 10_000);
                request.signal.addEventListener(
                  "abort",
                  () => {
                    clearTimeout(timer);
                    resolve();
                  },
                  { once: true },
                );
              });
              return;
            }
            if (mode === "utf8") {
              const text =
                "NVIDIA B200 SXM 显存容量为 180 GB HBM3e，带宽 8000 GB/s [1]。";
              const raw =
                `event: response.delta\ndata: ${JSON.stringify({ id: reqId, delta: text })}\n\n` +
                `event: response.completed\ndata: ${JSON.stringify({
                  id: reqId,
                  requestId: reqId,
                  provider: "mlx-vlm",
                  model: "gemma-bench",
                  text,
                  stopReason: "stop",
                  usage: { inputTokens: 12, outputTokens: 16, totalTokens: 28 },
                })}\n\n`;
              const bytes = encoder.encode(raw);
              for (let i = 0; i < bytes.length; i += 3) {
                safeEnqueue(bytes.slice(i, i + 3));
              }
              return;
            }
            if (mode === "invalid-citation") {
              const text = "不存在的引用来源 [9]。";
              safeEnqueue(
                encoder.encode(
                  `event: response.delta\ndata: ${JSON.stringify({ id: reqId, delta: text })}\n\n` +
                    `event: response.completed\ndata: ${JSON.stringify({
                      id: reqId,
                      requestId: reqId,
                      provider: "mlx-vlm",
                      model: "gemma-bench",
                      text,
                      stopReason: "stop",
                      usage: {
                        inputTokens: 5,
                        outputTokens: 6,
                        totalTokens: 11,
                      },
                    })}\n\n`,
                ),
              );
              return;
            }
            if (mode.startsWith("concurrent-")) {
              const tag = mode;
              for (let i = 0; i < 4; i++) {
                await Bun.sleep(Math.floor(Math.random() * 12));
                if (
                  !safeEnqueue(
                    encoder.encode(
                      `event: response.delta\ndata: ${JSON.stringify({ id: reqId, delta: `${tag}:${i} ` })}\n\n`,
                    ),
                  )
                ) {
                  return;
                }
              }
              const full = `${tag}:0 ${tag}:1 ${tag}:2 ${tag}:3 [1]`;
              safeEnqueue(
                encoder.encode(
                  `event: response.completed\ndata: ${JSON.stringify({
                    id: reqId,
                    requestId: reqId,
                    provider: "mlx-vlm",
                    model: "gemma-bench",
                    text: full,
                    stopReason: "stop",
                    usage: { inputTokens: 6, outputTokens: 8, totalTokens: 14 },
                  })}\n\n`,
                ),
              );
              return;
            }

            // Default latency benchmark mode: simulate model TTFT separately.
            await Bun.sleep(MODEL_TTFT_MS);
            if (request.signal.aborted) return;
            gatewayEmitTimes.set(reqId, performance.now());
            safeEnqueue(
              encoder.encode(
                `event: response.delta\ndata: ${JSON.stringify({ id: reqId, delta: "NVIDIA B200 SXM " })}\n\n`,
              ),
            );
            await Bun.sleep(5);
            safeEnqueue(
              encoder.encode(
                `event: response.delta\ndata: ${JSON.stringify({ id: reqId, delta: "has 180 GB HBM3e [1]." })}\n\n`,
              ),
            );
            safeEnqueue(
              encoder.encode(
                `event: response.completed\ndata: ${JSON.stringify({
                  id: reqId,
                  requestId: reqId,
                  provider: "mlx-vlm",
                  model: "gemma-bench",
                  text: "NVIDIA B200 SXM has 180 GB HBM3e [1].",
                  stopReason: "stop",
                  usage: { inputTokens: 15, outputTokens: 10, totalTokens: 25 },
                })}\n\n`,
              ),
            );
          } finally {
            release();
            try {
              controller.close();
            } catch {
              // already closed
            }
          }
        },
        cancel() {
          lastAbortAtMs = performance.now();
          release();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "X-Request-Id": reqId,
        },
      });
    })();
  },
});

const client = createMatrixAgentClient({
  baseUrl: gatewayServer.url.origin,
  token: TOKEN,
});
const assistant = createAssistantServiceFromEnv({
  search,
  client,
  env: {
    AI_MODEL: "mlx-vlm:gemma-bench",
    AI_ASSISTANT_TIMEOUT_MS: "30000",
  },
  onUsage: () => {},
});
const apiApp = createApp(async () => true, {
  search,
  assistant,
  rateLimit: { enabled: false },
});
const apiServer = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  idleTimeout: 120,
  fetch: apiApp.fetch,
});

const previousBaseUrl = process.env.API_BASE_URL;
process.env.API_BASE_URL = apiServer.url.origin;

try {
  // 1. Latency benchmark: separate modelFirstTokenMs vs Base forwarding overhead (Hono + Next.js proxy)
  const modelTtftSamples: number[] = [];
  const baseForwardSamples: number[] = [];
  const apiInternalForwardSamples: number[] = [];
  const RUNS = 20;

  for (let i = 0; i < RUNS; i++) {
    const reqId = `stream-lat-${i}`;
    let firstDeltaReceivedAt: number | undefined;
    let completedMetrics:
      | {
          modelFirstTokenMs?: number;
          baseFirstDeltaForwardMs?: number;
        }
      | undefined;

    const res = await proxyToApi(
      new Request("http://localhost:3000/api/v1/assistant/stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Request-Id": reqId,
        },
        body: JSON.stringify({ question: `[MODE:latency] run ${i}` }),
      }),
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-accel-buffering"), "no");
    assert.equal(res.headers.get("cache-control"), "no-cache, no-transform");

    await readSse(res, (event, data, at) => {
      if (
        event === "response.output_text.delta" &&
        firstDeltaReceivedAt === undefined
      ) {
        firstDeltaReceivedAt = at;
      }
      if (event === "response.completed") {
        completedMetrics = (data as { metrics: typeof completedMetrics })
          .metrics;
      }
    });

    const emittedAt = gatewayEmitTimes.get(reqId);
    assert.ok(emittedAt && firstDeltaReceivedAt, "Missing timing sample");
    baseForwardSamples.push(Math.max(0, firstDeltaReceivedAt - emittedAt));
    if (completedMetrics?.modelFirstTokenMs !== undefined) {
      modelTtftSamples.push(completedMetrics.modelFirstTokenMs);
    }
    if (completedMetrics?.baseFirstDeltaForwardMs !== undefined) {
      apiInternalForwardSamples.push(completedMetrics.baseFirstDeltaForwardMs);
    }
  }

  const endToEndForwardP50 = percentile(baseForwardSamples, 50);
  const endToEndForwardP95 = percentile(baseForwardSamples, 95);
  const endToEndForwardMax = percentile(baseForwardSamples, 100);
  const apiForwardP95 = percentile(apiInternalForwardSamples, 95);
  const modelTtftP50 = percentile(modelTtftSamples, 50);
  const modelTtftP95 = percentile(modelTtftSamples, 95);

  assert.ok(
    endToEndForwardP95 <= 100,
    `Expected Base extra forwarding latency P95 <= 100ms, got ${endToEndForwardP95}ms`,
  );
  console.log(
    JSON.stringify({
      check: "latency_benchmark",
      runs: RUNS,
      simulatedModelTtftMs: MODEL_TTFT_MS,
      modelFirstTokenMs: { p50: modelTtftP50, p95: modelTtftP95 },
      apiInternalForwardMs: { p95: apiForwardP95 },
      baseTotalForwardOverheadMs: {
        p50: endToEndForwardP50,
        p95: endToEndForwardP95,
        max: endToEndForwardMax,
      },
      status: "PASS",
    }),
  );

  // 2. Stop / disconnect cancels upstream within < 1000ms and leaves 0 active tasks
  const abortCtrl = new AbortController();
  const stopRes = await proxyToApi(
    new Request("http://localhost:3000/api/v1/assistant/stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": "stream-stop-test",
      },
      body: JSON.stringify({ question: "[MODE:pause] hold stream" }),
      signal: abortCtrl.signal,
    }),
  );
  const stopReader = stopRes.body?.getReader();
  assert.ok(stopReader);
  await stopReader.read();
  lastAbortAtMs = 0;
  const abortStart = performance.now();
  abortCtrl.abort();
  await stopReader.cancel().catch(() => undefined);
  await Bun.sleep(100);
  const abortLatencyMs = Math.round((lastAbortAtMs - abortStart) * 100) / 100;
  assert.ok(lastAbortAtMs > 0, "Expected upstream abort to fire");
  assert.ok(
    abortLatencyMs < 1_000,
    `Expected abort < 1000ms, got ${abortLatencyMs}ms`,
  );
  assert.equal(
    activeUpstream,
    0,
    "No lingering upstream inference tasks allowed",
  );
  console.log(
    JSON.stringify({
      check: "stop_and_disconnect",
      upstreamAbortLatencyMs: abortLatencyMs,
      activeUpstreamAfterCancel: activeUpstream,
      status: "PASS",
    }),
  );

  // 3. Multi-byte UTF-8 Chinese split across 3-byte chunks
  const utf8Res = await proxyToApi(
    new Request("http://localhost:3000/api/v1/assistant/stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": "stream-utf8-test",
      },
      body: JSON.stringify({ question: "[MODE:utf8] 显存容量？" }),
    }),
  );
  const utf8Chunks: string[] = [];
  await readSse(utf8Res, (event, data) => {
    if (event === "response.output_text.delta") {
      utf8Chunks.push((data as { delta: string }).delta);
    }
  });
  const utf8Text = utf8Chunks.join("");
  assert.equal(
    utf8Text,
    "NVIDIA B200 SXM 显存容量为 180 GB HBM3e，带宽 8000 GB/s [1]。",
  );
  assert.equal(utf8Text.includes("\uFFFD"), false);
  console.log(
    JSON.stringify({ check: "utf8_chinese_split_chunks", status: "PASS" }),
  );

  // 4. Citation validation fails closed on out-of-range markers
  const invRes = await proxyToApi(
    new Request("http://localhost:3000/api/v1/assistant/stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": "stream-invalid-citation",
      },
      body: JSON.stringify({ question: "[MODE:invalid-citation] test" }),
    }),
  );
  let lastInvEvent = "";
  let lastInvCode = "";
  await readSse(invRes, (event, data) => {
    lastInvEvent = event;
    if (event === "response.failed") {
      lastInvCode = (data as { code: string }).code;
    }
  });
  assert.equal(lastInvEvent, "response.failed");
  assert.equal(lastInvCode, "AI_CITATIONS_INVALID");
  console.log(
    JSON.stringify({
      check: "citation_validation_fail_closed",
      status: "PASS",
    }),
  );

  // 5. 10-way concurrent isolation
  const concurrentRuns = await Promise.all(
    Array.from({ length: 10 }, async (_, idx) => {
      const tag = `concurrent-${idx}`;
      const res = await proxyToApi(
        new Request("http://localhost:3000/api/v1/assistant/stream", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Request-Id": `stream-${tag}`,
          },
          body: JSON.stringify({ question: `[MODE:${tag}] isolate` }),
        }),
      );
      const deltas: string[] = [];
      let completed = "";
      await readSse(res, (event, data) => {
        if (event === "response.output_text.delta") {
          deltas.push((data as { delta: string }).delta);
        }
        if (event === "response.completed") {
          completed = (data as { answer: string }).answer;
        }
      });
      return { tag, streamed: deltas.join(""), completed };
    }),
  );
  for (const run of concurrentRuns) {
    assert.equal(
      run.streamed,
      `${run.tag}:0 ${run.tag}:1 ${run.tag}:2 ${run.tag}:3 `,
    );
    assert.equal(
      run.completed,
      `${run.tag}:0 ${run.tag}:1 ${run.tag}:2 ${run.tag}:3 [1]`,
    );
  }
  assert.equal(activeUpstream, 0);
  console.log(
    JSON.stringify({ check: "concurrent_isolation_10x", status: "PASS" }),
  );

  // 6. Multi-turn context forwarded as messages
  const mtRes = await proxyToApi(
    new Request("http://localhost:3000/api/v1/assistant/stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": "stream-multiturn",
      },
      body: JSON.stringify({
        question: "[MODE:latency] What about its bandwidth?",
        history: [
          { role: "user", content: "Tell me about B200." },
          { role: "assistant", content: "B200 has 180 GB HBM3e [1]." },
        ],
      }),
    }),
  );
  await mtRes.text();
  assert.equal(seenMultiTurnMessages, 3);
  console.log(
    JSON.stringify({ check: "multi_turn_history_forwarding", status: "PASS" }),
  );

  console.log("SSE streaming verification PASSED");
} finally {
  if (previousBaseUrl === undefined) {
    delete process.env.API_BASE_URL;
  } else {
    process.env.API_BASE_URL = previousBaseUrl;
  }
  apiServer.stop(true);
  gatewayServer.stop(true);
}
