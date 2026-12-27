import { ServiceError } from "../errors";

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
