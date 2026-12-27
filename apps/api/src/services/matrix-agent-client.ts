import { z } from "zod";

export interface MatrixAgentConfig {
  baseUrl: string;
  token: string;
}

export class MatrixAgentError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "MatrixAgentError";
    this.status = status;
    this.code = code;
  }
}

export const MatrixAgentHealthSchema = z.object({
  ok: z.boolean(),
  gatewayEnabled: z.boolean(),
  reason: z.string().optional(),
});

export const MatrixAgentUsageSchema = z.object({
  inputTokens: z.number().nonnegative(),
  outputTokens: z.number().nonnegative(),
  totalTokens: z.number().nonnegative(),
  cacheReadTokens: z.number().nonnegative().optional(),
  cacheWriteTokens: z.number().nonnegative().optional(),
});

export const MatrixAgentResponseSchema = z.object({
  id: z.string().min(1),
  provider: z.string().min(1),
  model: z.string().min(1),
  text: z.string(),
  stopReason: z.string().min(1),
  usage: MatrixAgentUsageSchema,
});

export const MatrixAgentEmbeddingSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  dimensions: z.number().int().positive(),
  normalized: z.boolean(),
  data: z.array(z.array(z.number())),
});

export const MatrixAgentModelsSchema = z.object({
  models: z.array(
    z.object({
      provider: z.string().min(1),
      id: z.string().min(1),
      type: z.enum(["chat", "embedding"]),
    }),
  ),
  warning: z.string().optional(),
});

const MatrixAgentErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
  }),
});

export type MatrixAgentHealth = z.infer<typeof MatrixAgentHealthSchema>;
export type MatrixAgentUsage = z.infer<typeof MatrixAgentUsageSchema>;
export type MatrixAgentResponse = z.infer<typeof MatrixAgentResponseSchema>;
export type MatrixAgentEmbedding = z.infer<typeof MatrixAgentEmbeddingSchema>;
export type MatrixAgentModels = z.infer<typeof MatrixAgentModelsSchema>;

export interface MatrixAgentRequestOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  requestId?: string;
}

export interface MatrixAgentCreateResponseInput
  extends MatrixAgentRequestOptions {
  provider?: string;
  model: string;
  system?: string;
  input?: string;
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  maxOutputTokens?: number;
  temperature?: number;
}

export interface MatrixAgentCreateEmbeddingsInput
  extends MatrixAgentRequestOptions {
  provider?: string;
  model: string;
  input: string[];
  dimensions?: number;
}

export interface MatrixAgentClient {
  health(
    options?: Omit<MatrixAgentRequestOptions, "requestId">,
  ): Promise<MatrixAgentHealth>;
  listModels(options?: MatrixAgentRequestOptions): Promise<MatrixAgentModels>;
  createResponse(
    input: MatrixAgentCreateResponseInput,
  ): Promise<MatrixAgentResponse>;
  createEmbeddings(
    input: MatrixAgentCreateEmbeddingsInput,
  ): Promise<MatrixAgentEmbedding>;
}

export function parseExplicitModel(raw: string): {
  provider: string;
  model: string;
} {
  const trimmed = raw.trim();
  const separator = trimmed.indexOf(":");
  if (separator < 1 || separator === trimmed.length - 1) {
    throw new Error('Model must use "provider:model" format');
  }
  const provider = trimmed.slice(0, separator).trim();
  const model = trimmed.slice(separator + 1).trim();
  if (!provider || !model || /\s/.test(provider)) {
    throw new Error('Model must use "provider:model" format');
  }
  return { provider, model };
}

export function resolveMatrixAgentConfig(
  env: Record<string, string | undefined> = Bun.env,
): MatrixAgentConfig | undefined {
  const rawUrl = env.MATRIX_AGENT_URL?.trim() ?? "";
  const token = env.MATRIX_AGENT_TOKEN?.trim() ?? "";
  if (!rawUrl && !token) return undefined;
  if (!rawUrl || !token) {
    throw new Error("MATRIX_AGENT_URL and MATRIX_AGENT_TOKEN must both be set");
  }
  if (!URL.canParse(rawUrl)) {
    throw new Error("MATRIX_AGENT_URL must be a valid HTTP(S) URL");
  }
  const parsed = new URL(rawUrl);
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(
      "MATRIX_AGENT_URL must be an HTTP(S) URL without credentials, query, or hash",
    );
  }
  if (!/^\/*$/.test(parsed.pathname)) {
    throw new Error(
      "MATRIX_AGENT_URL must be the gateway origin without a path (do not include /v1)",
    );
  }
  return {
    baseUrl: parsed.href.replace(/\/+$/, ""),
    token,
  };
}

function buildSignal(
  options?: MatrixAgentRequestOptions,
): AbortSignal | undefined {
  const timeoutMs = options?.timeoutMs;
  const timeoutSignal =
    timeoutMs !== undefined && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  if (options?.signal && timeoutSignal) {
    return AbortSignal.any([options.signal, timeoutSignal]);
  }
  return options?.signal ?? timeoutSignal;
}

async function readError(response: Response): Promise<MatrixAgentError> {
  const payload = await response.json().catch(() => null);
  const parsed = MatrixAgentErrorSchema.safeParse(payload);
  if (parsed.success) {
    return new MatrixAgentError(
      response.status,
      parsed.data.error.code,
      parsed.data.error.message,
    );
  }
  return new MatrixAgentError(
    response.status,
    "GATEWAY_ERROR",
    `Matrix-Agent request failed with HTTP ${response.status}`,
  );
}

export function createMatrixAgentClient(options: {
  baseUrl: string;
  token: string;
  fetch?: typeof fetch;
}): MatrixAgentClient {
  const baseUrl = options.baseUrl.trim().replace(/\/+$/, "");
  const token = options.token.trim();
  if (!baseUrl) {
    throw new Error("Matrix-Agent baseUrl must not be empty");
  }
  if (!token) {
    throw new Error("Matrix-Agent token must not be empty");
  }
  const request = options.fetch ?? fetch;

  async function send(
    url: string,
    init: RequestInit,
    opts?: MatrixAgentRequestOptions,
  ): Promise<Response> {
    try {
      return await request(url, init);
    } catch (error) {
      if (opts?.signal?.aborted) {
        throw new MatrixAgentError(
          499,
          "REQUEST_ABORTED",
          "Matrix-Agent request was aborted",
        );
      }
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new MatrixAgentError(
          504,
          "GATEWAY_TIMEOUT",
          "Matrix-Agent gateway request timed out",
        );
      }
      throw new MatrixAgentError(
        503,
        "GATEWAY_UNAVAILABLE",
        "Matrix-Agent gateway is unreachable",
      );
    }
  }

  function authHeaders(requestId?: string, hasJsonBody = false): Headers {
    const headers = new Headers({
      Authorization: `Bearer ${token}`,
    });
    if (hasJsonBody) {
      headers.set("Content-Type", "application/json");
    }
    if (requestId?.trim()) {
      headers.set("X-Request-Id", requestId.trim());
    }
    return headers;
  }

  return {
    async health(opts) {
      const reqOpts: MatrixAgentRequestOptions = {
        timeoutMs: opts?.timeoutMs ?? 2_000,
        ...(opts?.signal ? { signal: opts.signal } : {}),
      };
      const response = await send(
        `${baseUrl}/health/ready`,
        {
          method: "GET",
          redirect: "error",
          signal: buildSignal(reqOpts),
        },
        reqOpts,
      );
      if (response.status === 200 || response.status === 503) {
        const payload = await response.json().catch(() => null);
        const parsed = MatrixAgentHealthSchema.safeParse(payload);
        if (parsed.success) {
          return parsed.data;
        }
        if (response.status === 503) {
          const errParsed = MatrixAgentErrorSchema.safeParse(payload);
          if (errParsed.success) {
            throw new MatrixAgentError(
              response.status,
              errParsed.data.error.code,
              errParsed.data.error.message,
            );
          }
          throw new MatrixAgentError(
            503,
            "GATEWAY_ERROR",
            "Matrix-Agent request failed with HTTP 503",
          );
        }
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Invalid health response from Matrix-Agent",
        );
      }
      throw await readError(response);
    },

    async listModels(opts) {
      const reqOpts: MatrixAgentRequestOptions = {
        timeoutMs: opts?.timeoutMs ?? 10_000,
        ...(opts?.signal ? { signal: opts.signal } : {}),
        ...(opts?.requestId ? { requestId: opts.requestId } : {}),
      };
      const response = await send(
        `${baseUrl}/v1/models`,
        {
          method: "GET",
          headers: authHeaders(reqOpts.requestId),
          redirect: "error",
          signal: buildSignal(reqOpts),
        },
        reqOpts,
      );
      if (!response.ok) {
        throw await readError(response);
      }
      const payload = await response.json().catch(() => null);
      const parsed = MatrixAgentModelsSchema.safeParse(payload);
      if (!parsed.success) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Invalid models response from Matrix-Agent",
        );
      }
      return parsed.data;
    },

    async createResponse(input) {
      const body: Record<string, unknown> = {
        ...(input.provider !== undefined ? { provider: input.provider } : {}),
        model: input.model,
        ...(input.system !== undefined ? { system: input.system } : {}),
        ...(input.input !== undefined ? { input: input.input } : {}),
        ...(input.messages !== undefined ? { messages: input.messages } : {}),
        ...(input.maxOutputTokens !== undefined
          ? { maxOutputTokens: input.maxOutputTokens }
          : {}),
        ...(input.temperature !== undefined
          ? { temperature: input.temperature }
          : {}),
        stream: false,
      };
      const reqOpts: MatrixAgentRequestOptions = {
        timeoutMs: input.timeoutMs ?? 60_000,
        ...(input.signal ? { signal: input.signal } : {}),
        ...(input.requestId ? { requestId: input.requestId } : {}),
      };
      const response = await send(
        `${baseUrl}/v1/responses`,
        {
          method: "POST",
          headers: authHeaders(reqOpts.requestId, true),
          body: JSON.stringify(body),
          redirect: "error",
          signal: buildSignal(reqOpts),
        },
        reqOpts,
      );
      if (!response.ok) {
        throw await readError(response);
      }
      const payload = await response.json().catch(() => null);
      const parsed = MatrixAgentResponseSchema.safeParse(payload);
      if (!parsed.success) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Invalid inference response from Matrix-Agent",
        );
      }
      return parsed.data;
    },

    async createEmbeddings(input) {
      const expected = input.provider
        ? { provider: input.provider.trim(), model: input.model.trim() }
        : parseExplicitModel(input.model);
      const body: Record<string, unknown> = {
        ...(input.provider !== undefined ? { provider: input.provider } : {}),
        model: input.model,
        input: input.input,
        ...(input.dimensions !== undefined
          ? { dimensions: input.dimensions }
          : {}),
      };
      const reqOpts: MatrixAgentRequestOptions = {
        timeoutMs: input.timeoutMs ?? 30_000,
        ...(input.signal ? { signal: input.signal } : {}),
        ...(input.requestId ? { requestId: input.requestId } : {}),
      };
      const response = await send(
        `${baseUrl}/v1/embeddings`,
        {
          method: "POST",
          headers: authHeaders(reqOpts.requestId, true),
          body: JSON.stringify(body),
          redirect: "error",
          signal: buildSignal(reqOpts),
        },
        reqOpts,
      );
      if (!response.ok) {
        throw await readError(response);
      }
      const payload = await response.json().catch(() => null);
      const parsed = MatrixAgentEmbeddingSchema.safeParse(payload);
      if (!parsed.success) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Invalid embedding response from Matrix-Agent",
        );
      }
      const result = parsed.data;
      if (
        result.provider !== expected.provider ||
        result.model !== expected.model
      ) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Matrix-Agent returned embeddings for an unexpected model",
        );
      }
      if (result.data.length !== input.input.length) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          `Matrix-Agent returned ${result.data.length} embeddings for ${input.input.length} inputs`,
        );
      }
      if (
        input.dimensions !== undefined &&
        result.dimensions !== input.dimensions
      ) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          `Matrix-Agent returned ${result.dimensions} dimensions; expected ${input.dimensions}`,
        );
      }
      for (const vector of result.data) {
        if (vector.length !== result.dimensions) {
          throw new MatrixAgentError(
            502,
            "INVALID_RESPONSE",
            `Embedding vector length ${vector.length} does not match ${result.dimensions}`,
          );
        }
        let hasNonZero = false;
        for (const value of vector) {
          if (!Number.isFinite(value)) {
            throw new MatrixAgentError(
              502,
              "INVALID_RESPONSE",
              "Embedding vector contains non-finite values",
            );
          }
          if (value !== 0) hasNonZero = true;
        }
        if (!hasNonZero) {
          throw new MatrixAgentError(
            502,
            "INVALID_RESPONSE",
            "Embedding vector must not be all zeros",
          );
        }
      }
      return result;
    },
  };
}
