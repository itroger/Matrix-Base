import { expect, test } from "bun:test";
import {
  createMatrixAgentClient,
  MatrixAgentError,
  type MatrixAgentStreamEvent,
  mapMatrixAgentErrorToServiceError,
  parseExplicitModel,
  resolveMatrixAgentConfig,
} from "./matrix-agent-client";

test("resolveMatrixAgentConfig validates presence and URL shape", () => {
  expect(resolveMatrixAgentConfig({})).toBeUndefined();
  expect(() =>
    resolveMatrixAgentConfig({ MATRIX_AGENT_URL: "http://127.0.0.1:8787" }),
  ).toThrow(/both be set/);
  expect(() =>
    resolveMatrixAgentConfig({ MATRIX_AGENT_TOKEN: "gateway-secret-token" }),
  ).toThrow(/both be set/);
  expect(() =>
    resolveMatrixAgentConfig({
      MATRIX_AGENT_URL: "ftp://127.0.0.1:8787",
      MATRIX_AGENT_TOKEN: "gateway-secret-token",
    }),
  ).toThrow(/HTTP\(S\)/);
  expect(() =>
    resolveMatrixAgentConfig({
      MATRIX_AGENT_URL: "http://user:pass@127.0.0.1:8787",
      MATRIX_AGENT_TOKEN: "gateway-secret-token",
    }),
  ).toThrow(/without credentials/);
  expect(() =>
    resolveMatrixAgentConfig({
      MATRIX_AGENT_URL: "http://127.0.0.1:8787/v1",
      MATRIX_AGENT_TOKEN: "gateway-secret-token",
    }),
  ).toThrow(/do not include \/v1/);
  expect(() =>
    createMatrixAgentClient({
      baseUrl: "http://127.0.0.1:8787",
      token: "   ",
    }),
  ).toThrow(/token/);
  expect(
    resolveMatrixAgentConfig({
      MATRIX_AGENT_URL: "http://127.0.0.1:8787///",
      MATRIX_AGENT_TOKEN: "gateway-secret-token",
    }),
  ).toEqual({
    baseUrl: "http://127.0.0.1:8787",
    token: "gateway-secret-token",
  });
});

test("parseExplicitModel requires provider:model format", () => {
  expect(parseExplicitModel("mlx-vlm:mlx-community/gemma-4-26b")).toEqual({
    provider: "mlx-vlm",
    model: "mlx-community/gemma-4-26b",
  });
  expect(parseExplicitModel("openai:gpt-4o-mini")).toEqual({
    provider: "openai",
    model: "gpt-4o-mini",
  });
  expect(() => parseExplicitModel("gpt-4o-mini")).toThrow(/provider:model/);
  expect(() => parseExplicitModel(":model")).toThrow(/provider:model/);
  expect(() => parseExplicitModel("openai:")).toThrow(/provider:model/);
  expect(() => parseExplicitModel("my provider:model")).toThrow(
    /provider:model/,
  );
});

test("createMatrixAgentClient handles health, models, responses, embeddings, errors, and timeouts", async () => {
  let mode:
    | "ok"
    | "error"
    | "bad-schema"
    | "zero-vec"
    | "bad-dim"
    | "slow"
    | "host-lost"
    | "wrong-model"
    | "wrong-count"
    | "nan-vec" = "ok";
  const seen: Array<{
    path: string;
    auth: string | null;
    requestId: string | null;
    body: unknown;
  }> = [];

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      const body =
        request.method === "POST"
          ? await request.json().catch(() => null)
          : null;
      seen.push({
        path,
        auth: request.headers.get("authorization"),
        requestId: request.headers.get("x-request-id"),
        body,
      });
      if (mode === "slow") {
        await Bun.sleep(200);
      }
      if (mode === "host-lost" && path === "/health/ready") {
        return Response.json(
          { ok: false, gatewayEnabled: false, reason: "host_lost" },
          { status: 503 },
        );
      }
      if (mode === "error") {
        return Response.json(
          { error: { code: "MODEL_UNAVAILABLE", message: "missing key" } },
          { status: 503 },
        );
      }
      if (mode === "bad-schema") {
        return Response.json({ unexpected: true });
      }
      if (path === "/health/ready") {
        return Response.json({ ok: true, gatewayEnabled: true });
      }
      if (path === "/v1/models") {
        return Response.json({
          models: [
            { provider: "openai", id: "gpt-4o-mini", type: "chat" },
            {
              provider: "openai",
              id: "text-embedding-3-small",
              type: "embedding",
            },
          ],
        });
      }
      if (path === "/v1/responses") {
        return Response.json({
          id: "resp_1",
          provider: "mlx-vlm",
          model: "local-model",
          text: "Hello [1].",
          stopReason: "stop",
          usage: { inputTokens: 12, outputTokens: 6, totalTokens: 18 },
        });
      }
      if (path === "/v1/embeddings") {
        const req = body as {
          provider: string;
          model: string;
          input: string[];
          dimensions?: number;
        };
        const dims = mode === "bad-dim" ? 4 : (req.dimensions ?? 2);
        const vec =
          mode === "zero-vec"
            ? [0, 0]
            : mode === "nan-vec"
              ? [null, 0]
              : [1, 0];
        const data = mode === "wrong-count" ? [] : req.input.map(() => vec);
        return Response.json({
          provider: mode === "wrong-model" ? "other-provider" : req.provider,
          model: req.model,
          dimensions: dims,
          normalized: true,
          data,
        });
      }
      return new Response("not found", { status: 404 });
    },
  });

  try {
    const client = createMatrixAgentClient({
      baseUrl: server.url.href,
      token: "gw-token-1234567890",
    });

    expect(await client.health()).toEqual({ ok: true, gatewayEnabled: true });

    const models = await client.listModels({ requestId: "req-models" });
    expect(models.models).toHaveLength(2);
    expect(seen.at(-1)).toMatchObject({
      path: "/v1/models",
      auth: "Bearer gw-token-1234567890",
      requestId: "req-models",
    });

    const resp = await client.createResponse({
      provider: "mlx-vlm",
      model: "local-model",
      system: "sys",
      input: "hi",
      maxOutputTokens: 100,
      requestId: "req-resp",
    });
    expect(resp.text).toBe("Hello [1].");
    expect(resp.usage.totalTokens).toBe(18);
    expect(seen.at(-1)?.body).toEqual({
      provider: "mlx-vlm",
      model: "local-model",
      system: "sys",
      input: "hi",
      maxOutputTokens: 100,
      stream: false,
    });

    const emb = await client.createEmbeddings({
      provider: "local-embedding",
      model: "embed-m",
      input: ["hello"],
      dimensions: 2,
      requestId: "req-emb",
    });
    expect(emb.data).toEqual([[1, 0]]);
    expect(emb.dimensions).toBe(2);

    mode = "error";
    const err = await client
      .createResponse({ provider: "openai", model: "gpt-4o-mini", input: "hi" })
      .catch((caught: unknown) => caught);
    expect(err).toBeInstanceOf(MatrixAgentError);
    expect((err as MatrixAgentError).status).toBe(503);
    expect((err as MatrixAgentError).code).toBe("MODEL_UNAVAILABLE");

    mode = "bad-schema";
    await expect(
      client.createResponse({
        provider: "openai",
        model: "gpt-4o-mini",
        input: "hi",
      }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });

    mode = "bad-dim";
    await expect(
      client.createEmbeddings({
        provider: "local-embedding",
        model: "embed-m",
        input: ["a"],
        dimensions: 2,
      }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });

    mode = "zero-vec";
    await expect(
      client.createEmbeddings({
        provider: "local-embedding",
        model: "embed-m",
        input: ["a"],
        dimensions: 2,
      }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });

    mode = "host-lost";
    expect(await client.health()).toEqual({
      ok: false,
      gatewayEnabled: false,
      reason: "host_lost",
    });

    mode = "wrong-model";
    await expect(
      client.createEmbeddings({
        provider: "local-embedding",
        model: "embed-m",
        input: ["a"],
        dimensions: 2,
      }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });

    mode = "wrong-count";
    await expect(
      client.createEmbeddings({
        provider: "local-embedding",
        model: "embed-m",
        input: ["a"],
        dimensions: 2,
      }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });

    mode = "nan-vec";
    await expect(
      client.createEmbeddings({
        provider: "local-embedding",
        model: "embed-m",
        input: ["a"],
        dimensions: 2,
      }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });

    mode = "slow";
    const timeoutErr = await client
      .createResponse({
        provider: "mlx-vlm",
        model: "local-model",
        input: "hi",
        timeoutMs: 30,
      })
      .catch((caught: unknown) => caught);
    expect(timeoutErr).toBeInstanceOf(MatrixAgentError);
    expect((timeoutErr as MatrixAgentError).status).toBe(504);
    expect((timeoutErr as MatrixAgentError).code).toBe("GATEWAY_TIMEOUT");
  } finally {
    server.stop(true);
  }

  // Unreachable server produces sanitized error without leaking URL or port.
  const deadUrl = `http://127.0.0.1:${server.port}`;
  const deadClient = createMatrixAgentClient({
    baseUrl: deadUrl,
    token: "gw-token-1234567890",
  });
  const netErr = await deadClient
    .createEmbeddings({
      provider: "local-embedding",
      model: "embed-m",
      input: ["a"],
    })
    .catch((caught: unknown) => caught);
  expect(netErr).toBeInstanceOf(MatrixAgentError);
  expect((netErr as MatrixAgentError).status).toBe(503);
  expect((netErr as MatrixAgentError).code).toBe("GATEWAY_UNAVAILABLE");
  expect((netErr as MatrixAgentError).message).not.toContain(
    String(server.port),
  );
  expect((netErr as MatrixAgentError).message).not.toContain("127.0.0.1");
});

test("checkHealth, checkModel, assertModelAvailable, requestId, abort, and body-read timeout work", async () => {
  let mode: "ok" | "disabled" | "host-lost" | "slow-body" = "ok";
  const seenRequestIds: Array<string | null> = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      const reqId = request.headers.get("x-request-id");
      seenRequestIds.push(reqId);
      if (path === "/health/ready") {
        if (mode === "disabled") {
          return Response.json({ ok: true, gatewayEnabled: false });
        }
        if (mode === "host-lost") {
          return Response.json(
            { ok: false, gatewayEnabled: false, reason: "host_lost" },
            { status: 503 },
          );
        }
        return Response.json({ ok: true, gatewayEnabled: true });
      }
      if (path === "/v1/models") {
        return Response.json(
          {
            requestId: reqId ?? "generated-models",
            models: [
              {
                provider: "mlx-vlm",
                id: "local-chat",
                type: "chat",
                contextWindow: 32768,
                maxTokens: 1024,
                input: ["text"],
                reasoning: false,
                capabilities: {
                  streaming: true,
                  systemPrompt: true,
                  reasoning: false,
                  inputModalities: ["text"],
                  maxContextTokens: 32768,
                  maxOutputTokens: 1024,
                  local: true,
                },
              },
              {
                provider: "local-embedding",
                id: "local-emb",
                type: "embedding",
                capabilities: {
                  streaming: false,
                  maxBatchSize: 256,
                  maxInputLength: 32768,
                  maxDimensions: 768,
                  supportsDimensions: true,
                  local: true,
                },
              },
            ],
          },
          { headers: { "X-Request-Id": reqId ?? "generated-models" } },
        );
      }
      if (path === "/v1/responses" && mode === "slow-body") {
        const body = new ReadableStream({
          async start(controller) {
            controller.enqueue(new TextEncoder().encode("{"));
            await Bun.sleep(200);
            controller.close();
          },
        });
        return new Response(body, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (path === "/v1/responses") {
        await Bun.sleep(150);
        return Response.json({
          id: "r1",
          requestId: reqId,
          provider: "mlx-vlm",
          model: "local-chat",
          text: "ok",
          stopReason: "stop",
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        });
      }
      return new Response("not found", { status: 404 });
    },
  });
  try {
    const client = createMatrixAgentClient({
      baseUrl: server.url.href,
      token: "gw-token-1234567890",
    });

    // checkHealth states
    expect(await client.checkHealth()).toMatchObject({
      reachable: true,
      ok: true,
      gatewayEnabled: true,
      status: "ok",
    });
    mode = "disabled";
    expect(await client.checkHealth()).toMatchObject({
      reachable: true,
      ok: true,
      gatewayEnabled: false,
      status: "disabled",
      reason: "gateway_disabled",
    });
    mode = "host-lost";
    expect(await client.checkHealth()).toMatchObject({
      reachable: true,
      ok: false,
      gatewayEnabled: false,
      status: "unavailable",
      reason: "host_lost",
    });
    mode = "ok";

    // Auto-generated X-Request-Id when omitted
    const listed = await client.listModels();
    expect(listed.requestId).toBeTruthy();
    expect(seenRequestIds.at(-1)).toBe(listed.requestId ?? null);

    // checkModel & assertModelAvailable
    const chatOk = await client.checkModel({
      model: "mlx-vlm:local-chat",
      type: "chat",
      requireStreaming: true,
      requireSystemPrompt: true,
      maxOutputTokens: 512,
    });
    expect(chatOk.available).toBe(true);
    expect(
      (
        await client.assertModelAvailable({
          model: "local-embedding:local-emb",
          type: "embedding",
          dimensions: 768,
        })
      ).id,
    ).toBe("local-emb");

    const missing = await client.checkModel({
      model: "openai:missing-model",
      type: "chat",
    });
    expect(missing).toMatchObject({
      available: false,
      code: "MODEL_UNAVAILABLE",
    });

    const tooManyTokens = await client
      .assertModelAvailable({
        model: "mlx-vlm:local-chat",
        type: "chat",
        maxOutputTokens: 4096,
      })
      .catch((err: unknown) => err);
    expect(tooManyTokens).toBeInstanceOf(MatrixAgentError);
    expect((tooManyTokens as MatrixAgentError).status).toBe(422);
    expect((tooManyTokens as MatrixAgentError).code).toBe(
      "CAPABILITY_UNSUPPORTED",
    );

    const tooManyDims = await client.checkModel({
      model: "local-embedding:local-emb",
      type: "embedding",
      dimensions: 1536,
    });
    expect(tooManyDims).toMatchObject({
      available: false,
      code: "CAPABILITY_UNSUPPORTED",
    });

    // Caller abort -> 499 REQUEST_ABORTED (non-retryable)
    const abortController = new AbortController();
    setTimeout(() => abortController.abort(), 20);
    const abortErr = await client
      .createResponse({
        provider: "mlx-vlm",
        model: "local-chat",
        input: "hi",
        signal: abortController.signal,
        timeoutMs: 1_000,
      })
      .catch((err: unknown) => err);
    expect(abortErr).toBeInstanceOf(MatrixAgentError);
    expect((abortErr as MatrixAgentError).status).toBe(499);
    expect((abortErr as MatrixAgentError).code).toBe("REQUEST_ABORTED");
    expect((abortErr as MatrixAgentError).retryable).toBe(false);

    // Timeout during response body read -> 504 GATEWAY_TIMEOUT (retryable)
    mode = "slow-body";
    const bodyTimeoutErr = await client
      .createResponse({
        provider: "mlx-vlm",
        model: "local-chat",
        input: "hi",
        timeoutMs: 30,
      })
      .catch((err: unknown) => err);
    expect(bodyTimeoutErr).toBeInstanceOf(MatrixAgentError);
    expect((bodyTimeoutErr as MatrixAgentError).status).toBe(504);
    expect((bodyTimeoutErr as MatrixAgentError).code).toBe("GATEWAY_TIMEOUT");
    expect((bodyTimeoutErr as MatrixAgentError).retryable).toBe(true);
  } finally {
    server.stop(true);
  }

  // Unreachable checkHealth never throws
  const offlineClient = createMatrixAgentClient({
    baseUrl: `http://127.0.0.1:${server.port}`,
    token: "gw-token-1234567890",
  });
  expect(await offlineClient.checkHealth()).toMatchObject({
    reachable: false,
    ok: false,
    gatewayEnabled: false,
    status: "unavailable",
    reason: "GATEWAY_UNAVAILABLE",
  });
});

test("mapMatrixAgentErrorToServiceError maps assistant and semantic errors uniformly", () => {
  expect(
    mapMatrixAgentErrorToServiceError(
      new MatrixAgentError(504, "GATEWAY_TIMEOUT", "timeout"),
      "assistant",
    ),
  ).toMatchObject({ status: 504, code: "AI_TIMEOUT" });
  expect(
    mapMatrixAgentErrorToServiceError(
      new MatrixAgentError(499, "REQUEST_ABORTED", "aborted"),
      "assistant",
    ),
  ).toMatchObject({ status: 499, code: "REQUEST_ABORTED" });
  expect(
    mapMatrixAgentErrorToServiceError(
      new MatrixAgentError(400, "CONTEXT_LIMIT", "too long"),
      "assistant",
    ),
  ).toMatchObject({ status: 400, code: "AI_CONTEXT_LIMIT" });
  expect(
    mapMatrixAgentErrorToServiceError(
      new MatrixAgentError(503, "MODEL_UNAVAILABLE", "secret detail"),
      "assistant",
    ),
  ).toMatchObject({ status: 503, code: "AI_UNAVAILABLE" });
  expect(
    mapMatrixAgentErrorToServiceError(
      new MatrixAgentError(504, "GATEWAY_TIMEOUT", "timeout"),
      "semantic",
    ),
  ).toMatchObject({ status: 503, code: "SEMANTIC_UNAVAILABLE" });
  expect(
    mapMatrixAgentErrorToServiceError(
      new MatrixAgentError(499, "CANCELLED", "cancelled"),
      "semantic",
    ),
  ).toMatchObject({ status: 499, code: "REQUEST_ABORTED" });
});

test("health preserves structured error code on HTTP 500 and models reject mismatched capabilities", async () => {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === "/health/ready") {
        return Response.json(
          {
            error: {
              code: "SERVICE_UNAVAILABLE",
              message: "health probe crashed",
              requestId: "health-err-1",
            },
          },
          { status: 500, headers: { "X-Request-Id": "health-err-1" } },
        );
      }
      if (path === "/v1/models") {
        return Response.json({
          models: [
            {
              provider: "mlx-vlm",
              id: "bad-caps",
              type: "chat",
              capabilities: {
                streaming: false,
                maxBatchSize: 256,
                maxInputLength: 32768,
                maxDimensions: 768,
                supportsDimensions: true,
                local: true,
              },
            },
          ],
        });
      }
      return new Response("not found", { status: 404 });
    },
  });
  try {
    const client = createMatrixAgentClient({
      baseUrl: server.url.href,
      token: "gw-token-1234567890",
    });
    const healthErr = await client.health().catch((err: unknown) => err);
    expect(healthErr).toBeInstanceOf(MatrixAgentError);
    expect((healthErr as MatrixAgentError).status).toBe(500);
    expect((healthErr as MatrixAgentError).code).toBe("SERVICE_UNAVAILABLE");
    expect((healthErr as MatrixAgentError).requestId).toBe("health-err-1");

    const modelsErr = await client.listModels().catch((err: unknown) => err);
    expect(modelsErr).toBeInstanceOf(MatrixAgentError);
    expect((modelsErr as MatrixAgentError).code).toBe("INVALID_RESPONSE");
  } finally {
    server.stop(true);
  }
});

test("streamResponse parses SSE deltas, split UTF-8 Chinese, CRLF, errors, abort, timeout, and EOF", async () => {
  let mode:
    | "utf8-split"
    | "output-text-delta"
    | "cancelled"
    | "failed"
    | "pause"
    | "eof"
    | "http-401" = "utf8-split";
  let upstreamAborted = false;

  const encoder = new TextEncoder();
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const reqId = request.headers.get("x-request-id") ?? "fallback-req";
      if (mode === "http-401") {
        return Response.json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "bad token",
              requestId: reqId,
            },
          },
          { status: 401, headers: { "X-Request-Id": reqId } },
        );
      }
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          request.signal.addEventListener("abort", () => {
            upstreamAborted = true;
            try {
              controller.close();
            } catch {
              // already closed
            }
          });
          if (mode === "utf8-split") {
            const full =
              `event: response.created\r\n` +
              `data: ${JSON.stringify({ id: "r1", requestId: reqId, provider: "mlx-vlm", model: "gemma" })}\r\n\r\n` +
              `: keepalive\r\n\r\n` +
              `event: response.delta\r\n` +
              `data: ${JSON.stringify({ id: "r1", delta: "显存容量为 180 GB [1]。" })}\r\n\r\n` +
              `event: response.completed\r\n` +
              `data: ${JSON.stringify({
                id: "r1",
                requestId: reqId,
                provider: "mlx-vlm",
                model: "gemma",
                text: "显存容量为 180 GB [1]。",
                stopReason: "stop",
                usage: { inputTokens: 8, outputTokens: 6, totalTokens: 14 },
              })}\r\n\r\n`;
            const bytes = encoder.encode(full);
            // Cut every 3 bytes to guarantee multi-byte UTF-8 splits across chunks.
            for (let i = 0; i < bytes.length; i += 3) {
              controller.enqueue(bytes.slice(i, i + 3));
            }
            controller.close();
            return;
          }
          if (mode === "output-text-delta") {
            controller.enqueue(
              encoder.encode(
                `event: response.created\ndata: ${JSON.stringify({ id: "r2", provider: "mlx-vlm", model: "gemma" })}\n\n`,
              ),
            );
            controller.enqueue(
              encoder.encode(
                `event: response.output_text.delta\ndata: ${JSON.stringify({ id: "r2", delta: "Hello " })}\n\n`,
              ),
            );
            controller.enqueue(
              encoder.encode(
                `event: response.output_text.delta\ndata: ${JSON.stringify({ id: "r2", delta: "world [1]." })}\n\n`,
              ),
            );
            controller.enqueue(
              encoder.encode(
                `event: response.completed\ndata: ${JSON.stringify({
                  id: "r2",
                  provider: "mlx-vlm",
                  model: "gemma",
                  text: "Hello world [1].",
                  stopReason: "stop",
                  usage: { inputTokens: 2, outputTokens: 3, totalTokens: 5 },
                })}\n\n`,
              ),
            );
            controller.close();
            return;
          }
          if (mode === "cancelled") {
            controller.enqueue(
              encoder.encode(
                `event: response.created\ndata: ${JSON.stringify({ id: "r3", requestId: reqId, provider: "mlx-vlm", model: "gemma" })}\n\n` +
                  `event: response.error\ndata: ${JSON.stringify({ id: "r3", requestId: reqId, code: "CANCELLED", message: "cancelled" })}\n\n`,
              ),
            );
            controller.close();
            return;
          }
          if (mode === "failed") {
            controller.enqueue(
              encoder.encode(
                `event: response.created\ndata: ${JSON.stringify({ id: "r4", requestId: reqId, provider: "mlx-vlm", model: "gemma" })}\n\n` +
                  `event: response.error\ndata: ${JSON.stringify({ id: "r4", requestId: reqId, code: "GENERATION_FAILED", message: "boom" })}\n\n`,
              ),
            );
            controller.close();
            return;
          }
          if (mode === "eof") {
            controller.enqueue(
              encoder.encode(
                `event: response.created\ndata: ${JSON.stringify({ id: "r5", requestId: reqId, provider: "mlx-vlm", model: "gemma" })}\n\n` +
                  `event: response.delta\ndata: ${JSON.stringify({ id: "r5", delta: "partial" })}\n\n`,
              ),
            );
            controller.close();
            return;
          }
          if (mode === "pause") {
            controller.enqueue(
              encoder.encode(
                `event: response.created\ndata: ${JSON.stringify({ id: "r6", requestId: reqId, provider: "mlx-vlm", model: "gemma" })}\n\n` +
                  `event: response.delta\ndata: ${JSON.stringify({ id: "r6", delta: "first" })}\n\n`,
              ),
            );
            // Keep open until aborted or timed out.
            await Bun.sleep(5_000);
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "X-Request-Id": reqId,
        },
      });
    },
  });

  try {
    const client = createMatrixAgentClient({
      baseUrl: server.url.href,
      token: "gw-token-1234567890",
    });

    const collect = async (
      opts?: Partial<Parameters<typeof client.streamResponse>[0]>,
    ) => {
      const events: MatrixAgentStreamEvent[] = [];
      for await (const event of client.streamResponse({
        provider: "mlx-vlm",
        model: "gemma",
        input: "test",
        ...opts,
      })) {
        events.push(event);
      }
      return events;
    };

    // 1. Split UTF-8 Chinese + CRLF + keepalive
    const utf8Events = await collect({ requestId: "req-utf8" });
    expect(utf8Events.map((e) => e.event)).toEqual([
      "response.created",
      "response.output_text.delta",
      "response.completed",
    ]);
    const delta = utf8Events[1];
    expect(delta?.event).toBe("response.output_text.delta");
    if (delta?.event === "response.output_text.delta") {
      expect(delta.data.delta).toBe("显存容量为 180 GB [1]。");
      expect(delta.data.delta).not.toContain("\uFFFD");
      expect(delta.data.receivedAtMs).toBeGreaterThan(0);
    }
    expect(utf8Events[0]?.data).toMatchObject({ requestId: "req-utf8" });

    // 2. response.output_text.delta normalization + header requestId fallback
    mode = "output-text-delta";
    const otdEvents = await collect({ requestId: "req-otd" });
    expect(
      otdEvents
        .filter((e) => e.event === "response.output_text.delta")
        .map((e) => e.data.delta)
        .join(""),
    ).toBe("Hello world [1].");
    expect(otdEvents[0]?.data).toMatchObject({ requestId: "req-otd" });

    // 3. CANCELLED -> response.cancelled
    mode = "cancelled";
    const cancelEvents = await collect();
    expect(cancelEvents.at(-1)?.event).toBe("response.cancelled");

    // 4. GENERATION_FAILED -> response.failed (retryable)
    mode = "failed";
    const failEvents = await collect();
    expect(failEvents.at(-1)).toMatchObject({
      event: "response.failed",
      data: { code: "GENERATION_FAILED", retryable: true },
    });

    // 5. Premature EOF -> INVALID_RESPONSE
    mode = "eof";
    await expect(collect()).rejects.toMatchObject({
      status: 502,
      code: "INVALID_RESPONSE",
      retryable: true,
    });

    // 6. Pre-stream HTTP 401 -> MatrixAgentError
    mode = "http-401";
    await expect(collect()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });

    // 7. Mid-stream caller abort propagates upstream quickly
    mode = "pause";
    upstreamAborted = false;
    const abortCtrl = new AbortController();
    const seenEvents: MatrixAgentStreamEvent[] = [];
    const abortStart = performance.now();
    const abortErr = await (async () => {
      for await (const event of client.streamResponse({
        provider: "mlx-vlm",
        model: "gemma",
        input: "wait",
        signal: abortCtrl.signal,
        timeoutMs: 5_000,
      })) {
        seenEvents.push(event);
        if (event.event === "response.output_text.delta") {
          abortCtrl.abort();
        }
      }
    })().catch((err: unknown) => err);
    expect(seenEvents.map((e) => e.event)).toEqual([
      "response.created",
      "response.output_text.delta",
    ]);
    expect(abortErr).toBeInstanceOf(MatrixAgentError);
    expect((abortErr as MatrixAgentError).status).toBe(499);
    expect((abortErr as MatrixAgentError).code).toBe("REQUEST_ABORTED");
    expect(performance.now() - abortStart).toBeLessThan(1_000);
    await Bun.sleep(30);
    expect(upstreamAborted).toBe(true);

    // 8. Stream timeout -> GATEWAY_TIMEOUT (504)
    const timeoutErr = await collect({ timeoutMs: 40 }).catch(
      (err: unknown) => err,
    );
    expect(timeoutErr).toBeInstanceOf(MatrixAgentError);
    expect((timeoutErr as MatrixAgentError).status).toBe(504);
    expect((timeoutErr as MatrixAgentError).code).toBe("GATEWAY_TIMEOUT");
  } finally {
    server.stop(true);
  }
});
