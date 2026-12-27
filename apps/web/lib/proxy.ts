import { logWebEvent } from "./logger";

function getApiBaseUrl(): string {
  const key = "API_BASE_URL";
  return process.env[key] ?? "http://127.0.0.1:3080";
}

const MAX_PROXY_REQUEST_BYTES = 512 * 1024;
const MAX_PROXY_RESPONSE_BYTES = 10 * 1024 * 1024;

const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "authorization",
  "content-type",
  "cookie",
  "origin",
  "referer",
  "traceparent",
  "tracestate",
  "user-agent",
  "x-request-id",
] as const;

const FORWARDED_RESPONSE_HEADERS = [
  "cache-control",
  "content-disposition",
  "etag",
  "expires",
  "location",
  "pragma",
  "retry-after",
  "vary",
  "www-authenticate",
  "x-ratelimit-limit",
  "x-ratelimit-remaining",
  "x-ratelimit-reset",
] as const;

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<ArrayBuffer | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // already released
    }
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined.buffer as ArrayBuffer;
}

export async function proxyToApi(request: Request): Promise<Response> {
  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(
    `${incomingUrl.pathname}${incomingUrl.search}`,
    getApiBaseUrl(),
  );
  const requestId =
    request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const startedAt = performance.now();

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }
  headers.set("x-request-id", requestId);
  if (!headers.has("origin")) {
    headers.set("origin", incomingUrl.origin);
  }
  if (process.env.TRUST_PROXY_HEADERS === "true") {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) headers.set("x-forwarded-for", forwarded);
    const realIp = request.headers.get("x-real-ip");
    if (realIp) headers.set("x-real-ip", realIp);
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  let body: ArrayBuffer | undefined;

  const isAssistantPath =
    request.method === "POST" &&
    (incomingUrl.pathname === "/api/v1/assistant" ||
      incomingUrl.pathname === "/api/v1/assistant/stream");

  // Allow the assistant API to return its own timeout response.
  const assistantTimeout = Number(process.env.AI_ASSISTANT_TIMEOUT_MS);
  const timeoutMs = isAssistantPath
    ? (Number.isSafeInteger(assistantTimeout) && assistantTimeout > 0
        ? assistantTimeout
        : 180_000) + 5_000
    : 8_000;

  const upstreamController = new AbortController();
  const onClientAbort = () => {
    upstreamController.abort(request.signal.reason);
  };
  if (request.signal.aborted) {
    upstreamController.abort(request.signal.reason);
  } else {
    request.signal.addEventListener("abort", onClientAbort, { once: true });
  }
  let proxyTimedOut = false;
  const timeoutTimer = setTimeout(() => {
    proxyTimedOut = true;
    upstreamController.abort(new DOMException("Proxy timeout", "TimeoutError"));
  }, timeoutMs);

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    clearTimeout(timeoutTimer);
    request.signal.removeEventListener("abort", onClientAbort);
  };

  try {
    if (hasBody) {
      const declaredLength = Number(request.headers.get("content-length"));
      if (
        Number.isFinite(declaredLength) &&
        declaredLength > MAX_PROXY_REQUEST_BYTES
      ) {
        cleanup();
        return Response.json(
          {
            error: {
              code: "PAYLOAD_TOO_LARGE",
              message: "Request body exceeds the allowed size",
            },
          },
          {
            status: 413,
            headers: {
              "x-request-id": requestId,
              "x-content-type-options": "nosniff",
            },
          },
        );
      }
      const bytes = request.body
        ? await readStreamWithLimit(request.body, MAX_PROXY_REQUEST_BYTES)
        : new ArrayBuffer(0);
      if (bytes === null) {
        cleanup();
        return Response.json(
          {
            error: {
              code: "PAYLOAD_TOO_LARGE",
              message: "Request body exceeds the allowed size",
            },
          },
          {
            status: 413,
            headers: {
              "x-request-id": requestId,
              "x-content-type-options": "nosniff",
            },
          },
        );
      }
      body = bytes;
    }
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: upstreamController.signal,
    });

    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
    if (upstream.status >= 500) {
      logWebEvent("warn", "api_proxy_upstream_error", {
        requestId,
        method: request.method,
        path: incomingUrl.pathname,
        status: upstream.status,
        durationMs,
      });
    }

    const responseHeaders = new Headers();
    const contentType = upstream.headers.get("content-type");
    if (contentType) {
      responseHeaders.set("content-type", contentType);
    }
    for (const headerName of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(headerName);
      if (value) {
        responseHeaders.set(headerName, value);
      }
    }
    const upstreamRequestId = upstream.headers.get("x-request-id");
    responseHeaders.set("x-request-id", upstreamRequestId ?? requestId);
    responseHeaders.set("x-content-type-options", "nosniff");
    for (const cookie of upstream.headers.getSetCookie()) {
      responseHeaders.append("set-cookie", cookie);
    }

    const isEventStream =
      contentType?.toLowerCase().includes("text/event-stream") ?? false;
    if (isEventStream && upstream.body) {
      responseHeaders.set(
        "content-type",
        contentType || "text/event-stream; charset=utf-8",
      );
      responseHeaders.set("cache-control", "no-cache, no-transform");
      responseHeaders.set("connection", "keep-alive");
      responseHeaders.set("x-accel-buffering", "no");

      const reader = upstream.body.getReader();
      let readerReleased = false;
      const releaseReader = () => {
        if (readerReleased) return;
        readerReleased = true;
        try {
          reader.releaseLock();
        } catch {
          // stream already released
        }
      };
      const passThrough = new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            const { done, value } = await reader.read();
            if (done) {
              releaseReader();
              cleanup();
              controller.close();
              return;
            }
            if (value) {
              controller.enqueue(value);
            }
          } catch (error) {
            cleanup();
            releaseReader();
            if (request.signal.aborted) {
              try {
                controller.close();
              } catch {
                // already closed
              }
              return;
            }
            controller.error(error);
          }
        },
        async cancel(reason) {
          upstreamController.abort(reason);
          cleanup();
          try {
            await reader.cancel(reason).catch(() => undefined);
          } finally {
            releaseReader();
          }
        },
      });

      return new Response(passThrough, {
        status: upstream.status,
        headers: responseHeaders,
      });
    }

    try {
      const bytes = upstream.body
        ? await readStreamWithLimit(upstream.body, MAX_PROXY_RESPONSE_BYTES)
        : new ArrayBuffer(0);
      if (bytes === null) {
        cleanup();
        logWebEvent("warn", "api_proxy_response_too_large", {
          requestId,
          method: request.method,
          path: incomingUrl.pathname,
        });
        return Response.json(
          {
            error: {
              code: "UPSTREAM_RESPONSE_TOO_LARGE",
              message: "API response exceeded the allowed size",
            },
          },
          {
            status: 502,
            headers: {
              "x-request-id": requestId,
              "x-content-type-options": "nosniff",
            },
          },
        );
      }
      return new Response(bytes, {
        status: upstream.status,
        headers: responseHeaders,
      });
    } finally {
      cleanup();
    }
  } catch {
    cleanup();
    if (request.signal.aborted) {
      return new Response(null, {
        status: 499,
        headers: {
          "x-request-id": requestId,
          "x-content-type-options": "nosniff",
        },
      });
    }
    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
    if (proxyTimedOut) {
      logWebEvent("warn", "api_proxy_timeout", {
        requestId,
        method: request.method,
        path: incomingUrl.pathname,
        durationMs,
      });
      return Response.json(
        {
          error: {
            code: "REQUEST_TIMEOUT",
            message: "API request timed out",
          },
        },
        {
          status: 504,
          headers: {
            "x-request-id": requestId,
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    logWebEvent("error", "api_proxy_failed", {
      requestId,
      method: request.method,
      path: incomingUrl.pathname,
      durationMs,
    });
    return Response.json(
      {
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Matrix-Base API is unreachable",
        },
      },
      {
        status: 503,
        headers: {
          "x-request-id": requestId,
          "x-content-type-options": "nosniff",
        },
      },
    );
  }
}
