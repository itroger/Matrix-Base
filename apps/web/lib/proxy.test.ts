import { expect, test } from "bun:test";
import {
  nativeAbortController,
  nativeFetch,
  nativeHeaders,
  nativeReadableStream,
  nativeRequest,
  nativeResponse,
} from "../happydom";
import { proxyToApi } from "./proxy";

test("proxyToApi streams SSE chunks without buffering and propagates cancellation", async () => {
  const prev = {
    fetch: globalThis.fetch,
    AbortController: globalThis.AbortController,
    Request: globalThis.Request,
    Response: globalThis.Response,
    Headers: globalThis.Headers,
    ReadableStream: globalThis.ReadableStream,
  };
  globalThis.fetch = nativeFetch;
  globalThis.AbortController = nativeAbortController;
  globalThis.Request = nativeRequest;
  globalThis.Response = nativeResponse;
  globalThis.Headers = nativeHeaders;
  globalThis.ReadableStream = nativeReadableStream;

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let releaseSecondChunk: (() => void) | undefined;
  let upstreamAborted = false;

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/api/v1/assistant/stream") {
        const stream = new nativeReadableStream<Uint8Array>({
          async start(controller) {
            request.signal.addEventListener("abort", () => {
              upstreamAborted = true;
              try {
                controller.close();
              } catch {
                // already closed
              }
            });
            controller.enqueue(
              encoder.encode(
                'event: response.output_text.delta\ndata: {"delta":"chunk-1"}\n\n',
              ),
            );
            await new Promise<void>((resolve) => {
              releaseSecondChunk = resolve;
            });
            if (request.signal.aborted) return;
            controller.enqueue(
              encoder.encode(
                'event: response.output_text.delta\ndata: {"delta":"chunk-2"}\n\n',
              ),
            );
            controller.close();
          },
        });
        return new nativeResponse(stream, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "X-Request-Id": "upstream-sse-1",
            "X-RateLimit-Remaining": "19",
          },
        });
      }
      return nativeResponse.json(
        { ok: true },
        {
          headers: {
            "X-Request-Id": "upstream-json-1",
            "Cache-Control": "no-store",
            Vary: "cookie",
          },
        },
      );
    },
  });

  const previousBase = process.env.API_BASE_URL;
  process.env.API_BASE_URL = server.url.origin;
  try {
    // 1. Unbuffered SSE: chunk-1 must arrive BEFORE chunk-2 is released.
    const req1 = new nativeRequest(
      "http://localhost:3000/api/v1/assistant/stream",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ question: "stream test" }),
      },
    );
    const res1 = await proxyToApi(req1);
    expect(res1.status).toBe(200);
    expect(res1.headers.get("content-type")).toContain("text/event-stream");
    expect(res1.headers.get("cache-control")).toBe("no-cache, no-transform");
    expect(res1.headers.get("x-accel-buffering")).toBe("no");
    expect(res1.headers.get("x-request-id")).toBe("upstream-sse-1");
    expect(res1.headers.get("x-ratelimit-remaining")).toBe("19");

    const reader1 = res1.body?.getReader();
    expect(reader1).toBeDefined();
    const firstRead = await reader1?.read();
    expect(firstRead?.done).toBe(false);
    expect(decoder.decode(firstRead?.value)).toContain("chunk-1");

    releaseSecondChunk?.();
    const secondRead = await reader1?.read();
    expect(decoder.decode(secondRead?.value)).toContain("chunk-2");
    const finalRead = await reader1?.read();
    expect(finalRead?.done).toBe(true);

    // 2. Cancelling the proxied stream aborts upstream quickly.
    upstreamAborted = false;
    releaseSecondChunk = undefined;
    const req2 = new nativeRequest(
      "http://localhost:3000/api/v1/assistant/stream",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "cancel test" }),
      },
    );
    const res2 = await proxyToApi(req2);
    const reader2 = res2.body?.getReader();
    await reader2?.read();
    const abortStart = performance.now();
    await reader2?.cancel("user stop");
    await Bun.sleep(60);
    expect(upstreamAborted).toBe(true);
    expect(performance.now() - abortStart).toBeLessThan(1_000);

    // 3. Non-SSE JSON requests continue to work cleanly.
    const jsonRes = await proxyToApi(
      new nativeRequest("http://localhost:3000/api/v1/status"),
    );
    expect(jsonRes.status).toBe(200);
    expect(await jsonRes.json()).toEqual({ ok: true });
    expect(jsonRes.headers.get("x-request-id")).toBe("upstream-json-1");
    expect(jsonRes.headers.get("cache-control")).toBe("no-store");
    expect(jsonRes.headers.get("vary")).toBe("cookie");
  } finally {
    if (previousBase === undefined) {
      delete process.env.API_BASE_URL;
    } else {
      process.env.API_BASE_URL = previousBase;
    }
    server.stop(true);
    globalThis.fetch = prev.fetch;
    globalThis.AbortController = prev.AbortController;
    globalThis.Request = prev.Request;
    globalThis.Response = prev.Response;
    globalThis.Headers = prev.Headers;
    globalThis.ReadableStream = prev.ReadableStream;
  }
});
