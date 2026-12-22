import { logWebEvent } from "./logger";

function getApiBaseUrl(): string {
  const key = "API_BASE_URL";
  return process.env[key] ?? "http://127.0.0.1:3080";
}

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
  "x-forwarded-for",
  "x-request-id",
] as const;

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

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;

  // Allow the assistant API to return its own timeout response.
  const assistantTimeout = Number(process.env.AI_ASSISTANT_TIMEOUT_MS);
  const timeoutMs =
    request.method === "POST" && incomingUrl.pathname === "/api/v1/assistant"
      ? (Number.isSafeInteger(assistantTimeout) && assistantTimeout > 0
          ? assistantTimeout
          : 180_000) + 5_000
      : 8_000;

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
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
    const location = upstream.headers.get("location");
    if (location) {
      responseHeaders.set("location", location);
    }
    const upstreamRequestId = upstream.headers.get("x-request-id");
    responseHeaders.set("x-request-id", upstreamRequestId ?? requestId);
    responseHeaders.set("x-content-type-options", "nosniff");
    for (const cookie of upstream.headers.getSetCookie()) {
      responseHeaders.append("set-cookie", cookie);
    }

    return new Response(await upstream.arrayBuffer(), {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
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
          message: "MatrixBase API is unreachable",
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
