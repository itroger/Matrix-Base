import { expect, test } from "bun:test";
import {
  createMatrixAgentClient,
  MatrixAgentError,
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
