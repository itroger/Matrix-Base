import { z } from "zod";
import { ServiceError } from "../errors";

export interface MatrixAgentConfig {
  baseUrl: string;
  token: string;
}

export type MatrixAgentErrorCode =
  | "UNAUTHORIZED"
  | "INVALID_REQUEST"
  | "PROVIDER_FORBIDDEN"
  | "PROVIDER_UNSUPPORTED"
  | "MODEL_UNAVAILABLE"
  | "CAPABILITY_UNSUPPORTED"
  | "CONTEXT_LIMIT"
  | "LOCAL_UNAVAILABLE"
  | "EMBEDDING_UNAVAILABLE"
  | "EMBEDDING_INVALID"
  | "GENERATION_FAILED"
  | "HOST_UNAVAILABLE"
  | "SERVICE_UNAVAILABLE"
  | "GATEWAY_UNAVAILABLE"
  | "GATEWAY_TIMEOUT"
  | "GATEWAY_ERROR"
  | "INVALID_RESPONSE"
  | "REQUEST_ABORTED"
  | "CANCELLED"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED";

export const RETRYABLE_MATRIX_AGENT_ERROR_CODES = new Set<string>([
  "GATEWAY_UNAVAILABLE",
  "GATEWAY_TIMEOUT",
  "HOST_UNAVAILABLE",
  "LOCAL_UNAVAILABLE",
  "SERVICE_UNAVAILABLE",
  "EMBEDDING_UNAVAILABLE",
  "GENERATION_FAILED",
  "RATE_LIMITED",
]);

export interface MatrixAgentErrorOptions {
  requestId?: string;
  retryable?: boolean;
}

export class MatrixAgentError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly retryable: boolean;

  constructor(
    status: number,
    code: string,
    message: string,
    options?: MatrixAgentErrorOptions,
  ) {
    super(message);
    this.name = "MatrixAgentError";
    this.status = status;
    this.code = code;
    if (options?.requestId) {
      this.requestId = options.requestId;
    }
    this.retryable =
      options?.retryable ?? RETRYABLE_MATRIX_AGENT_ERROR_CODES.has(code);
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
  requestId: z.string().min(1).optional(),
  provider: z.string().min(1),
  model: z.string().min(1),
  text: z.string(),
  stopReason: z.string().min(1),
  usage: MatrixAgentUsageSchema,
});

export const MatrixAgentEmbeddingSchema = z.object({
  requestId: z.string().min(1).optional(),
  provider: z.string().min(1),
  model: z.string().min(1),
  dimensions: z.number().int().positive(),
  normalized: z.boolean(),
  data: z.array(z.array(z.number())),
  usage: MatrixAgentUsageSchema.optional(),
});

export const MatrixAgentChatCapabilitiesSchema = z.object({
  streaming: z.boolean(),
  systemPrompt: z.boolean(),
  reasoning: z.boolean(),
  inputModalities: z.array(z.string()),
  maxContextTokens: z.number().int().nonnegative(),
  maxOutputTokens: z.number().int().nonnegative(),
  local: z.boolean(),
});

export const MatrixAgentEmbeddingCapabilitiesSchema = z.object({
  streaming: z.literal(false),
  maxBatchSize: z.number().int().positive(),
  maxInputLength: z.number().int().positive(),
  maxDimensions: z.number().int().positive(),
  supportsDimensions: z.boolean(),
  local: z.boolean(),
});

const MatrixAgentBaseModelSchema = z.object({
  provider: z.string().min(1),
  id: z.string().min(1),
  contextWindow: z.number().int().nonnegative().optional(),
  maxTokens: z.number().int().nonnegative().optional(),
  input: z.array(z.string()).optional(),
  reasoning: z.boolean().optional(),
});

export const MatrixAgentModelSchema = z.discriminatedUnion("type", [
  MatrixAgentBaseModelSchema.extend({
    type: z.literal("chat"),
    capabilities: MatrixAgentChatCapabilitiesSchema.optional(),
  }),
  MatrixAgentBaseModelSchema.extend({
    type: z.literal("embedding"),
    capabilities: MatrixAgentEmbeddingCapabilitiesSchema.optional(),
  }),
]);

export const MatrixAgentModelsSchema = z.object({
  requestId: z.string().min(1).optional(),
  models: z.array(MatrixAgentModelSchema),
  warning: z.string().optional(),
});

const MatrixAgentErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    requestId: z.string().min(1).optional(),
  }),
});

export type MatrixAgentHealth = z.infer<typeof MatrixAgentHealthSchema>;
export type MatrixAgentUsage = z.infer<typeof MatrixAgentUsageSchema>;
export type MatrixAgentResponse = z.infer<typeof MatrixAgentResponseSchema>;
export type MatrixAgentEmbedding = z.infer<typeof MatrixAgentEmbeddingSchema>;
export type MatrixAgentChatCapabilities = z.infer<
  typeof MatrixAgentChatCapabilitiesSchema
>;
export type MatrixAgentEmbeddingCapabilities = z.infer<
  typeof MatrixAgentEmbeddingCapabilitiesSchema
>;
export type MatrixAgentModel = z.infer<typeof MatrixAgentModelSchema>;
export type MatrixAgentModels = z.infer<typeof MatrixAgentModelsSchema>;

const MatrixAgentStreamCreatedSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1).optional(),
  provider: z.string().min(1),
  model: z.string().min(1),
});

const MatrixAgentStreamDeltaSchema = z.object({
  id: z.string().min(1),
  delta: z.string(),
});

const MatrixAgentStreamErrorSchema = z.object({
  id: z.string().min(1).optional(),
  requestId: z.string().min(1).optional(),
  code: z.string().min(1),
  message: z.string(),
  retryable: z.boolean().optional(),
});

const MatrixAgentStreamCancelledSchema = z.object({
  id: z.string().min(1).optional(),
  requestId: z.string().min(1).optional(),
  code: z.string().min(1).optional(),
  message: z.string().optional(),
  reason: z.string().optional(),
});

export type MatrixAgentStreamEvent =
  | {
      event: "response.created";
      data: {
        id: string;
        requestId: string;
        provider: string;
        model: string;
      };
    }
  | {
      event: "response.output_text.delta";
      data: {
        id: string;
        delta: string;
        receivedAtMs: number;
      };
    }
  | {
      event: "response.completed";
      data: MatrixAgentResponse;
    }
  | {
      event: "response.failed";
      data: {
        id: string;
        requestId: string;
        code: string;
        message: string;
        retryable: boolean;
      };
    }
  | {
      event: "response.cancelled";
      data: {
        id: string;
        requestId: string;
        code: string;
        message: string;
      };
    };

export interface MatrixAgentHealthCheck {
  reachable: boolean;
  ok: boolean;
  gatewayEnabled: boolean;
  status: "ok" | "disabled" | "unavailable";
  reason?: string;
  latencyMs: number;
}

export interface MatrixAgentRequestOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  requestId?: string;
}

export interface MatrixAgentModelCheckInput extends MatrixAgentRequestOptions {
  provider?: string;
  model: string;
  type: "chat" | "embedding";
  requireStreaming?: boolean;
  requireSystemPrompt?: boolean;
  dimensions?: number;
  maxOutputTokens?: number;
}

export interface MatrixAgentModelCheckResult {
  available: boolean;
  provider: string;
  modelId: string;
  type: "chat" | "embedding";
  model?: MatrixAgentModel;
  code?: "MODEL_UNAVAILABLE" | "CAPABILITY_UNSUPPORTED";
  reason?: string;
  warning?: string;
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
  checkHealth(
    options?: Omit<MatrixAgentRequestOptions, "requestId">,
  ): Promise<MatrixAgentHealthCheck>;
  listModels(options?: MatrixAgentRequestOptions): Promise<MatrixAgentModels>;
  checkModel(
    input: MatrixAgentModelCheckInput,
  ): Promise<MatrixAgentModelCheckResult>;
  assertModelAvailable(
    input: MatrixAgentModelCheckInput,
  ): Promise<MatrixAgentModel>;
  createResponse(
    input: MatrixAgentCreateResponseInput,
  ): Promise<MatrixAgentResponse>;
  streamResponse(
    input: MatrixAgentCreateResponseInput,
  ): AsyncGenerator<MatrixAgentStreamEvent>;
  createEmbeddings(
    input: MatrixAgentCreateEmbeddingsInput,
  ): Promise<MatrixAgentEmbedding>;
}

const MAX_SSE_BUFFER_CHARS = 2 * 1024 * 1024;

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

function resolveTargetModel(input: { provider?: string; model: string }): {
  provider: string;
  model: string;
} {
  if (input.provider?.trim()) {
    const provider = input.provider.trim();
    const model = input.model.trim();
    if (!model) {
      throw new Error('Model must use "provider:model" format');
    }
    return { provider, model };
  }
  return parseExplicitModel(input.model);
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

export function mapMatrixAgentErrorToServiceError(
  error: unknown,
  scope: "assistant" | "semantic",
): ServiceError {
  if (error instanceof ServiceError) return error;
  if (error instanceof MatrixAgentError) {
    if (error.code === "REQUEST_ABORTED" || error.code === "CANCELLED") {
      return new ServiceError(
        499,
        "REQUEST_ABORTED",
        scope === "assistant"
          ? "AI assistant request was cancelled"
          : "Semantic search request was cancelled",
      );
    }
    if (scope === "assistant") {
      if (error.code === "GATEWAY_TIMEOUT") {
        return new ServiceError(
          504,
          "AI_TIMEOUT",
          "AI assistant request timed out",
        );
      }
      if (error.code === "CONTEXT_LIMIT") {
        return new ServiceError(
          400,
          "AI_CONTEXT_LIMIT",
          "Question and retrieved context exceed model limit",
        );
      }
      return new ServiceError(
        503,
        "AI_UNAVAILABLE",
        "AI assistant failed to generate a response",
      );
    }
    return new ServiceError(
      503,
      "SEMANTIC_UNAVAILABLE",
      `Embedding provider failed: ${error.message}`,
    );
  }
  if (scope === "assistant") {
    return new ServiceError(
      503,
      "AI_UNAVAILABLE",
      "AI assistant failed to generate a response",
    );
  }
  return new ServiceError(
    503,
    "SEMANTIC_UNAVAILABLE",
    error instanceof Error
      ? `Embedding provider failed: ${error.message}`
      : "Embedding provider failed",
  );
}

function createCombinedSignal(options?: MatrixAgentRequestOptions): {
  signal?: AbortSignal;
  timeoutSignal?: AbortSignal;
} {
  const timeoutMs = options?.timeoutMs;
  const timeoutSignal =
    timeoutMs !== undefined && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  if (options?.signal && timeoutSignal) {
    return {
      signal: AbortSignal.any([options.signal, timeoutSignal]),
      timeoutSignal,
    };
  }
  const signal = options?.signal ?? timeoutSignal;
  return {
    ...(signal ? { signal } : {}),
    ...(timeoutSignal ? { timeoutSignal } : {}),
  };
}

function resolveRequestId(value?: string): string {
  const trimmed = value?.trim();
  if (trimmed && /^[a-zA-Z0-9._-]{1,128}$/.test(trimmed)) {
    return trimmed;
  }
  return crypto.randomUUID();
}

function readHeaderRequestId(
  response: Response,
  fallback?: string,
): string | undefined {
  const header = response.headers.get("x-request-id")?.trim();
  return header || fallback;
}

function classifyTransportError(
  error: unknown,
  callerSignal: AbortSignal | undefined,
  timeoutSignal: AbortSignal | undefined,
  requestId: string | undefined,
): MatrixAgentError {
  if (callerSignal?.aborted) {
    return new MatrixAgentError(
      499,
      "REQUEST_ABORTED",
      "Matrix-Agent request was aborted",
      { ...(requestId ? { requestId } : {}), retryable: false },
    );
  }
  if (
    timeoutSignal?.aborted ||
    (error instanceof Error && error.name === "TimeoutError")
  ) {
    return new MatrixAgentError(
      504,
      "GATEWAY_TIMEOUT",
      "Matrix-Agent gateway request timed out",
      { ...(requestId ? { requestId } : {}), retryable: true },
    );
  }
  return new MatrixAgentError(
    503,
    "GATEWAY_UNAVAILABLE",
    "Matrix-Agent gateway is unreachable",
    { ...(requestId ? { requestId } : {}), retryable: true },
  );
}

function isChatCapabilities(
  caps: MatrixAgentModel["capabilities"],
): caps is MatrixAgentChatCapabilities {
  return Boolean(caps && "systemPrompt" in caps);
}

function isEmbeddingCapabilities(
  caps: MatrixAgentModel["capabilities"],
): caps is MatrixAgentEmbeddingCapabilities {
  return Boolean(caps && "maxDimensions" in caps);
}

function validateModelCapabilities(
  model: MatrixAgentModel,
  input: MatrixAgentModelCheckInput,
): { code: "CAPABILITY_UNSUPPORTED"; reason: string } | null {
  const caps = model.capabilities;
  if (input.type === "chat") {
    if (input.requireStreaming && isChatCapabilities(caps) && !caps.streaming) {
      return {
        code: "CAPABILITY_UNSUPPORTED",
        reason: `Model ${model.provider}:${model.id} does not support streaming`,
      };
    }
    if (
      input.requireSystemPrompt &&
      isChatCapabilities(caps) &&
      !caps.systemPrompt
    ) {
      return {
        code: "CAPABILITY_UNSUPPORTED",
        reason: `Model ${model.provider}:${model.id} does not support system prompts`,
      };
    }
    const maxOutputTokens = isChatCapabilities(caps)
      ? caps.maxOutputTokens
      : model.maxTokens;
    if (
      input.maxOutputTokens !== undefined &&
      maxOutputTokens !== undefined &&
      maxOutputTokens > 0 &&
      input.maxOutputTokens > maxOutputTokens
    ) {
      return {
        code: "CAPABILITY_UNSUPPORTED",
        reason: `Model ${model.provider}:${model.id} maxOutputTokens ${maxOutputTokens} is below required ${input.maxOutputTokens}`,
      };
    }
  } else if (input.dimensions !== undefined && isEmbeddingCapabilities(caps)) {
    if (!caps.supportsDimensions) {
      return {
        code: "CAPABILITY_UNSUPPORTED",
        reason: `Model ${model.provider}:${model.id} does not support custom dimensions`,
      };
    }
    if (input.dimensions > caps.maxDimensions) {
      return {
        code: "CAPABILITY_UNSUPPORTED",
        reason: `Model ${model.provider}:${model.id} maxDimensions ${caps.maxDimensions} is below required ${input.dimensions}`,
      };
    }
  }
  return null;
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

  async function sendJson(
    url: string,
    init: RequestInit,
    opts?: {
      callerSignal?: AbortSignal;
      timeoutSignal?: AbortSignal;
      requestId?: string;
    },
  ): Promise<{ response: Response; payload: unknown }> {
    let response: Response;
    try {
      response = await request(url, init);
    } catch (error) {
      throw classifyTransportError(
        error,
        opts?.callerSignal,
        opts?.timeoutSignal,
        opts?.requestId,
      );
    }
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch (error) {
      if (opts?.callerSignal?.aborted || opts?.timeoutSignal?.aborted) {
        throw classifyTransportError(
          error,
          opts?.callerSignal,
          opts?.timeoutSignal,
          readHeaderRequestId(response, opts?.requestId),
        );
      }
      payload = null;
    }
    return { response, payload };
  }

  function authHeaders(requestId: string, hasJsonBody = false): Headers {
    const headers = new Headers({
      Authorization: `Bearer ${token}`,
      "X-Request-Id": requestId,
    });
    if (hasJsonBody) {
      headers.set("Content-Type", "application/json");
    }
    return headers;
  }

  function throwParsedError(
    response: Response,
    payload: unknown,
    fallbackRequestId?: string,
  ): never {
    const parsed = MatrixAgentErrorSchema.safeParse(payload);
    const requestId =
      (parsed.success ? parsed.data.error.requestId : undefined) ??
      readHeaderRequestId(response, fallbackRequestId);
    if (parsed.success) {
      throw new MatrixAgentError(
        response.status,
        parsed.data.error.code,
        parsed.data.error.message,
        requestId ? { requestId } : undefined,
      );
    }
    throw new MatrixAgentError(
      response.status,
      "GATEWAY_ERROR",
      `Matrix-Agent request failed with HTTP ${response.status}`,
      requestId ? { requestId } : undefined,
    );
  }

  const client: MatrixAgentClient = {
    async health(opts) {
      const timeoutMs = opts?.timeoutMs ?? 2_000;
      const { signal, timeoutSignal } = createCombinedSignal({
        timeoutMs,
        ...(opts?.signal ? { signal: opts.signal } : {}),
      });
      const { response, payload } = await sendJson(
        `${baseUrl}/health/ready`,
        {
          method: "GET",
          redirect: "error",
          signal,
        },
        { callerSignal: opts?.signal, timeoutSignal },
      );
      if (response.status === 200 || response.status === 503) {
        const parsed = MatrixAgentHealthSchema.safeParse(payload);
        if (parsed.success) {
          return parsed.data;
        }
        if (response.status === 503) {
          throwParsedError(response, payload);
        }
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Invalid health response from Matrix-Agent",
          { retryable: false },
        );
      }
      throwParsedError(response, payload);
    },

    async checkHealth(opts) {
      const startedAt = performance.now();
      try {
        const health = await client.health(opts);
        const latencyMs =
          Math.round((performance.now() - startedAt) * 100) / 100;
        if (!health.ok) {
          return {
            reachable: true,
            ok: false,
            gatewayEnabled: health.gatewayEnabled,
            status: "unavailable",
            ...(health.reason ? { reason: health.reason } : {}),
            latencyMs,
          };
        }
        if (!health.gatewayEnabled) {
          return {
            reachable: true,
            ok: true,
            gatewayEnabled: false,
            status: "disabled",
            reason: "gateway_disabled",
            latencyMs,
          };
        }
        return {
          reachable: true,
          ok: true,
          gatewayEnabled: true,
          status: "ok",
          latencyMs,
        };
      } catch (error) {
        const latencyMs =
          Math.round((performance.now() - startedAt) * 100) / 100;
        return {
          reachable: false,
          ok: false,
          gatewayEnabled: false,
          status: "unavailable",
          reason:
            error instanceof MatrixAgentError
              ? error.code
              : "GATEWAY_UNAVAILABLE",
          latencyMs,
        };
      }
    },

    async listModels(opts) {
      const requestId = resolveRequestId(opts?.requestId);
      const { signal, timeoutSignal } = createCombinedSignal({
        timeoutMs: opts?.timeoutMs ?? 10_000,
        ...(opts?.signal ? { signal: opts.signal } : {}),
      });
      const { response, payload } = await sendJson(
        `${baseUrl}/v1/models`,
        {
          method: "GET",
          headers: authHeaders(requestId),
          redirect: "error",
          signal,
        },
        { callerSignal: opts?.signal, timeoutSignal, requestId },
      );
      if (!response.ok) {
        throwParsedError(response, payload, requestId);
      }
      const parsed = MatrixAgentModelsSchema.safeParse(payload);
      if (!parsed.success) {
        const headerRequestId = readHeaderRequestId(response, requestId);
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Invalid models response from Matrix-Agent",
          {
            ...(headerRequestId ? { requestId: headerRequestId } : {}),
            retryable: false,
          },
        );
      }
      const finalRequestId =
        parsed.data.requestId ?? readHeaderRequestId(response, requestId);
      return {
        ...parsed.data,
        ...(finalRequestId ? { requestId: finalRequestId } : {}),
      };
    },

    async checkModel(input) {
      const target = resolveTargetModel(input);
      const catalog = await client.listModels({
        ...(input.timeoutMs !== undefined
          ? { timeoutMs: input.timeoutMs }
          : {}),
        ...(input.signal ? { signal: input.signal } : {}),
        ...(input.requestId ? { requestId: input.requestId } : {}),
      });
      const match = catalog.models.find(
        (item) =>
          item.provider === target.provider &&
          item.id === target.model &&
          item.type === input.type,
      );
      if (!match) {
        return {
          available: false,
          provider: target.provider,
          modelId: target.model,
          type: input.type,
          code: "MODEL_UNAVAILABLE",
          reason: `Model ${target.provider}:${target.model} (${input.type}) is not available on Matrix-Agent`,
          ...(catalog.warning ? { warning: catalog.warning } : {}),
          ...(catalog.requestId ? { requestId: catalog.requestId } : {}),
        };
      }
      const capabilityError = validateModelCapabilities(match, input);
      if (capabilityError) {
        return {
          available: false,
          provider: target.provider,
          modelId: target.model,
          type: input.type,
          model: match,
          code: capabilityError.code,
          reason: capabilityError.reason,
          ...(catalog.warning ? { warning: catalog.warning } : {}),
          ...(catalog.requestId ? { requestId: catalog.requestId } : {}),
        };
      }
      return {
        available: true,
        provider: target.provider,
        modelId: target.model,
        type: input.type,
        model: match,
        ...(catalog.warning ? { warning: catalog.warning } : {}),
        ...(catalog.requestId ? { requestId: catalog.requestId } : {}),
      };
    },

    async assertModelAvailable(input) {
      const check = await client.checkModel(input);
      if (!check.available || !check.model) {
        const status = check.code === "CAPABILITY_UNSUPPORTED" ? 422 : 404;
        throw new MatrixAgentError(
          status,
          check.code ?? "MODEL_UNAVAILABLE",
          check.reason ??
            `Model ${check.provider}:${check.modelId} is unavailable`,
          {
            ...(check.requestId ? { requestId: check.requestId } : {}),
            retryable: false,
          },
        );
      }
      return check.model;
    },

    async createResponse(input) {
      const requestId = resolveRequestId(input.requestId);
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
      const { signal, timeoutSignal } = createCombinedSignal({
        timeoutMs: input.timeoutMs ?? 60_000,
        ...(input.signal ? { signal: input.signal } : {}),
      });
      const { response, payload } = await sendJson(
        `${baseUrl}/v1/responses`,
        {
          method: "POST",
          headers: authHeaders(requestId, true),
          body: JSON.stringify(body),
          redirect: "error",
          signal,
        },
        { callerSignal: input.signal, timeoutSignal, requestId },
      );
      if (!response.ok) {
        throwParsedError(response, payload, requestId);
      }
      const parsed = MatrixAgentResponseSchema.safeParse(payload);
      if (!parsed.success) {
        const headerRequestId = readHeaderRequestId(response, requestId);
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Invalid inference response from Matrix-Agent",
          {
            ...(headerRequestId ? { requestId: headerRequestId } : {}),
            retryable: false,
          },
        );
      }
      const finalRequestId =
        parsed.data.requestId ?? readHeaderRequestId(response, requestId);
      return {
        ...parsed.data,
        ...(finalRequestId ? { requestId: finalRequestId } : {}),
      };
    },

    async *streamResponse(input) {
      const requestId = resolveRequestId(input.requestId);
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
        stream: true,
      };
      const { signal, timeoutSignal } = createCombinedSignal({
        timeoutMs: input.timeoutMs ?? 180_000,
        ...(input.signal ? { signal: input.signal } : {}),
      });
      const headers = authHeaders(requestId, true);
      headers.set("Accept", "text/event-stream");

      let response: Response;
      try {
        response = await request(`${baseUrl}/v1/responses`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          redirect: "error",
          signal,
        });
      } catch (error) {
        throw classifyTransportError(
          error,
          input.signal,
          timeoutSignal,
          requestId,
        );
      }

      const headerRequestId = readHeaderRequestId(response, requestId);
      if (!response.ok) {
        let payload: unknown = null;
        try {
          payload = await response.json();
        } catch (error) {
          if (input.signal?.aborted || timeoutSignal?.aborted) {
            throw classifyTransportError(
              error,
              input.signal,
              timeoutSignal,
              headerRequestId,
            );
          }
          payload = null;
        }
        throwParsedError(response, payload, headerRequestId);
      }

      const contentType = response.headers.get("content-type")?.toLowerCase();
      if (!contentType?.includes("text/event-stream") || !response.body) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Matrix-Agent did not return an SSE stream",
          {
            ...(headerRequestId ? { requestId: headerRequestId } : {}),
            retryable: false,
          },
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      const onAbort = () => {
        void reader.cancel().catch(() => undefined);
      };
      if (signal?.aborted) {
        onAbort();
      } else {
        signal?.addEventListener("abort", onAbort, { once: true });
      }

      let buffer = "";
      let currentEvent = "message";
      let dataLines: string[] = [];
      let frameDataChars = 0;
      let streamDone = false;
      let sawTerminal = false;
      let lastId = headerRequestId ?? requestId;

      const assertStreamBuffer = (length: number) => {
        if (length > MAX_SSE_BUFFER_CHARS) {
          throw new MatrixAgentError(
            502,
            "INVALID_RESPONSE",
            "Matrix-Agent SSE stream exceeded maximum buffer size",
            {
              ...(headerRequestId ? { requestId: headerRequestId } : {}),
              retryable: false,
            },
          );
        }
      };

      const parseFrame = (
        eventName: string,
        rawData: string,
      ): MatrixAgentStreamEvent | null => {
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawData);
        } catch {
          throw new MatrixAgentError(
            502,
            "INVALID_RESPONSE",
            "Malformed JSON payload in Matrix-Agent SSE stream",
            {
              ...(headerRequestId ? { requestId: headerRequestId } : {}),
              retryable: false,
            },
          );
        }
        if (eventName === "response.created") {
          const parsed = MatrixAgentStreamCreatedSchema.safeParse(parsedJson);
          if (!parsed.success) {
            throw new MatrixAgentError(
              502,
              "INVALID_RESPONSE",
              "Invalid response.created event from Matrix-Agent",
              {
                ...(headerRequestId ? { requestId: headerRequestId } : {}),
                retryable: false,
              },
            );
          }
          lastId = parsed.data.id;
          return {
            event: "response.created",
            data: {
              id: parsed.data.id,
              requestId: parsed.data.requestId ?? headerRequestId ?? requestId,
              provider: parsed.data.provider,
              model: parsed.data.model,
            },
          };
        }
        if (
          eventName === "response.delta" ||
          eventName === "response.output_text.delta"
        ) {
          const parsed = MatrixAgentStreamDeltaSchema.safeParse(parsedJson);
          if (!parsed.success) {
            throw new MatrixAgentError(
              502,
              "INVALID_RESPONSE",
              "Invalid delta event from Matrix-Agent",
              {
                ...(headerRequestId ? { requestId: headerRequestId } : {}),
                retryable: false,
              },
            );
          }
          lastId = parsed.data.id;
          return {
            event: "response.output_text.delta",
            data: {
              id: parsed.data.id,
              delta: parsed.data.delta,
              receivedAtMs: performance.now(),
            },
          };
        }
        if (eventName === "response.completed") {
          const parsed = MatrixAgentResponseSchema.safeParse(parsedJson);
          if (!parsed.success) {
            throw new MatrixAgentError(
              502,
              "INVALID_RESPONSE",
              "Invalid response.completed event from Matrix-Agent",
              {
                ...(headerRequestId ? { requestId: headerRequestId } : {}),
                retryable: false,
              },
            );
          }
          lastId = parsed.data.id;
          sawTerminal = true;
          const finalRequestId =
            parsed.data.requestId ?? headerRequestId ?? requestId;
          return {
            event: "response.completed",
            data: {
              ...parsed.data,
              requestId: finalRequestId,
            },
          };
        }
        if (eventName === "response.cancelled") {
          const parsed = MatrixAgentStreamCancelledSchema.safeParse(parsedJson);
          if (!parsed.success) {
            throw new MatrixAgentError(
              502,
              "INVALID_RESPONSE",
              "Invalid response.cancelled event from Matrix-Agent",
              {
                ...(headerRequestId ? { requestId: headerRequestId } : {}),
                retryable: false,
              },
            );
          }
          sawTerminal = true;
          return {
            event: "response.cancelled",
            data: {
              id: parsed.data.id ?? lastId,
              requestId: parsed.data.requestId ?? headerRequestId ?? requestId,
              code: parsed.data.code ?? "CANCELLED",
              message:
                parsed.data.message ??
                parsed.data.reason ??
                "Request cancelled",
            },
          };
        }
        if (eventName === "response.error" || eventName === "response.failed") {
          const parsed = MatrixAgentStreamErrorSchema.safeParse(parsedJson);
          if (!parsed.success) {
            throw new MatrixAgentError(
              502,
              "INVALID_RESPONSE",
              "Invalid error event from Matrix-Agent",
              {
                ...(headerRequestId ? { requestId: headerRequestId } : {}),
                retryable: false,
              },
            );
          }
          sawTerminal = true;
          const errRequestId =
            parsed.data.requestId ?? headerRequestId ?? requestId;
          const errId = parsed.data.id ?? lastId;
          if (parsed.data.code === "CANCELLED") {
            return {
              event: "response.cancelled",
              data: {
                id: errId,
                requestId: errRequestId,
                code: parsed.data.code,
                message: parsed.data.message,
              },
            };
          }
          return {
            event: "response.failed",
            data: {
              id: errId,
              requestId: errRequestId,
              code: parsed.data.code,
              message: parsed.data.message,
              retryable:
                parsed.data.retryable ??
                RETRYABLE_MATRIX_AGENT_ERROR_CODES.has(parsed.data.code),
            },
          };
        }
        return null;
      };

      const dispatchBuffered = (): MatrixAgentStreamEvent | null => {
        if (dataLines.length === 0) {
          currentEvent = "message";
          frameDataChars = 0;
          return null;
        }
        const eventName = currentEvent;
        const rawData = dataLines.join("\n");
        currentEvent = "message";
        dataLines = [];
        frameDataChars = 0;
        return parseFrame(eventName, rawData);
      };

      try {
        while (true) {
          let readResult: Awaited<ReturnType<typeof reader.read>>;
          try {
            readResult = await reader.read();
          } catch (error) {
            throw classifyTransportError(
              error,
              input.signal,
              timeoutSignal,
              headerRequestId,
            );
          }
          if (readResult.done) {
            streamDone = true;
            buffer += decoder.decode();
            assertStreamBuffer(buffer.length);
            break;
          }
          buffer += decoder.decode(readResult.value, { stream: true });
          assertStreamBuffer(buffer.length);

          while (true) {
            const newlineIdx = buffer.indexOf("\n");
            if (newlineIdx === -1) break;
            let line = buffer.slice(0, newlineIdx);
            buffer = buffer.slice(newlineIdx + 1);
            if (line.endsWith("\r")) {
              line = line.slice(0, -1);
            }
            if (line === "") {
              const event = dispatchBuffered();
              if (event) {
                yield event;
                if (sawTerminal) return;
              }
              continue;
            }
            if (line.startsWith(":")) continue;
            const colonIdx = line.indexOf(":");
            const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
            let value = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
            if (value.startsWith(" ")) value = value.slice(1);
            if (field === "event") {
              currentEvent = value || "message";
            } else if (field === "data") {
              frameDataChars += value.length;
              assertStreamBuffer(frameDataChars);
              dataLines.push(value);
            }
          }
        }

        if (buffer.length > 0) {
          let trailing = buffer;
          if (trailing.endsWith("\r")) trailing = trailing.slice(0, -1);
          if (trailing && !trailing.startsWith(":")) {
            const colonIdx = trailing.indexOf(":");
            const field =
              colonIdx === -1 ? trailing : trailing.slice(0, colonIdx);
            let value = colonIdx === -1 ? "" : trailing.slice(colonIdx + 1);
            if (value.startsWith(" ")) value = value.slice(1);
            if (field === "event") {
              currentEvent = value || "message";
            } else if (field === "data") {
              frameDataChars += value.length;
              assertStreamBuffer(frameDataChars);
              dataLines.push(value);
            }
          }
        }
        const finalEvent = dispatchBuffered();
        if (finalEvent) {
          yield finalEvent;
          if (sawTerminal) return;
        }
        if (input.signal?.aborted) {
          throw new MatrixAgentError(
            499,
            "REQUEST_ABORTED",
            "Matrix-Agent stream was aborted",
            {
              ...(headerRequestId ? { requestId: headerRequestId } : {}),
              retryable: false,
            },
          );
        }
        if (timeoutSignal?.aborted) {
          throw new MatrixAgentError(
            504,
            "GATEWAY_TIMEOUT",
            "Matrix-Agent gateway stream timed out",
            {
              ...(headerRequestId ? { requestId: headerRequestId } : {}),
              retryable: true,
            },
          );
        }
        if (!sawTerminal) {
          throw new MatrixAgentError(
            502,
            "INVALID_RESPONSE",
            "Matrix-Agent SSE stream ended before a terminal event",
            {
              ...(headerRequestId ? { requestId: headerRequestId } : {}),
              retryable: true,
            },
          );
        }
      } finally {
        signal?.removeEventListener("abort", onAbort);
        if (!streamDone) {
          void reader.cancel().catch(() => undefined);
        }
        reader.releaseLock();
      }
    },

    async createEmbeddings(input) {
      const expected = resolveTargetModel(input);
      const requestId = resolveRequestId(input.requestId);
      const body: Record<string, unknown> = {
        ...(input.provider !== undefined ? { provider: input.provider } : {}),
        model: input.model,
        input: input.input,
        ...(input.dimensions !== undefined
          ? { dimensions: input.dimensions }
          : {}),
      };
      const { signal, timeoutSignal } = createCombinedSignal({
        timeoutMs: input.timeoutMs ?? 30_000,
        ...(input.signal ? { signal: input.signal } : {}),
      });
      const { response, payload } = await sendJson(
        `${baseUrl}/v1/embeddings`,
        {
          method: "POST",
          headers: authHeaders(requestId, true),
          body: JSON.stringify(body),
          redirect: "error",
          signal,
        },
        { callerSignal: input.signal, timeoutSignal, requestId },
      );
      if (!response.ok) {
        throwParsedError(response, payload, requestId);
      }
      const headerRequestId = readHeaderRequestId(response, requestId);
      const parsed = MatrixAgentEmbeddingSchema.safeParse(payload);
      if (!parsed.success) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Invalid embedding response from Matrix-Agent",
          {
            ...(headerRequestId ? { requestId: headerRequestId } : {}),
            retryable: false,
          },
        );
      }
      const result = parsed.data;
      const finalRequestId = result.requestId ?? headerRequestId;
      const errOpts = {
        ...(finalRequestId ? { requestId: finalRequestId } : {}),
        retryable: false,
      };
      if (
        result.provider !== expected.provider ||
        result.model !== expected.model
      ) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          "Matrix-Agent returned embeddings for an unexpected model",
          errOpts,
        );
      }
      if (result.data.length !== input.input.length) {
        throw new MatrixAgentError(
          502,
          "INVALID_RESPONSE",
          `Matrix-Agent returned ${result.data.length} embeddings for ${input.input.length} inputs`,
          errOpts,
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
          errOpts,
        );
      }
      for (const vector of result.data) {
        if (vector.length !== result.dimensions) {
          throw new MatrixAgentError(
            502,
            "INVALID_RESPONSE",
            `Embedding vector length ${vector.length} does not match ${result.dimensions}`,
            errOpts,
          );
        }
        let hasNonZero = false;
        for (const value of vector) {
          if (!Number.isFinite(value)) {
            throw new MatrixAgentError(
              502,
              "INVALID_RESPONSE",
              "Embedding vector contains non-finite values",
              errOpts,
            );
          }
          if (value !== 0) hasNonZero = true;
        }
        if (!hasNonZero) {
          throw new MatrixAgentError(
            502,
            "INVALID_RESPONSE",
            "Embedding vector must not be all zeros",
            errOpts,
          );
        }
      }
      return {
        ...result,
        ...(finalRequestId ? { requestId: finalRequestId } : {}),
      };
    },
  };

  return client;
}
