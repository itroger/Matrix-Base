export class ApiClientError extends Error {
  readonly status: number;
  readonly info?: {
    error?: {
      code?: string;
      message?: string;
      details?: unknown;
    };
  };

  constructor(message: string, status: number, info?: ApiClientError["info"]) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.info = info;
  }
}

const DEFAULT_TIMEOUT_MS = 4_000;

export interface ApiClientOptions extends RequestInit {
  /** Optional per-request timeout override in milliseconds. */
  timeoutMs?: number;
}

function getApiBaseUrl(): string {
  if (typeof process === "undefined") return "http://127.0.0.1:3080";
  return process.env.API_BASE_URL ?? "http://127.0.0.1:3080";
}

function resolveRequestUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  if (typeof window !== "undefined") return url;
  return new URL(url, getApiBaseUrl()).toString();
}

function createRequestSignal(
  callerSignal: AbortSignal | null | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new Error("Request timed out")),
    timeoutMs,
  );
  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    },
  };
}

/**
 * Shared fetch mutator for the Orval-generated typed API client.
 * Browser callers use same-origin relative URLs handled by the Next.js proxy;
 * server components and SSR route to API_BASE_URL directly. The timeout and
 * caller abort signal stay active through response body consumption.
 */
export async function apiClient<T>(
  url: string,
  options: ApiClientOptions = {},
): Promise<T> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: callerSignal,
    ...init
  } = options;
  const { signal, cleanup } = createRequestSignal(callerSignal, timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch(resolveRequestUrl(url), {
        cache: "no-store",
        ...init,
        signal,
      });
    } catch (error) {
      const message =
        signal.aborted && typeof signal.reason === "object" && signal.reason
          ? signal.reason instanceof Error
            ? signal.reason.message
            : "Request was aborted"
          : error instanceof Error
            ? error.message
            : "Network request failed";
      throw new ApiClientError(message, 0);
    }
    if (!response.ok) {
      let info: ApiClientError["info"];
      try {
        info = (await response.json()) as ApiClientError["info"];
      } catch {
        info = undefined;
      }
      throw new ApiClientError(
        info?.error?.message ?? `Request failed (${response.status})`,
        response.status,
        info,
      );
    }
    if (response.status === 204) {
      return undefined as T;
    }
    try {
      return (await response.json()) as T;
    } catch {
      if (signal.aborted) {
        throw new ApiClientError(
          signal.reason instanceof Error
            ? signal.reason.message
            : "Request timed out",
          0,
        );
      }
      throw new ApiClientError("Response body was not valid JSON", 502);
    }
  } finally {
    cleanup();
  }
}
