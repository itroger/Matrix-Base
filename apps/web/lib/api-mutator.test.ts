import { expect, test } from "bun:test";
import {
  nativeAbortController,
  nativeFetch,
  nativeHeaders,
  nativeReadableStream,
  nativeRequest,
  nativeResponse,
} from "../happydom";
import { ApiClientError, apiClient } from "./api-mutator";

function withNativeFetch<T>(fn: () => Promise<T>): Promise<T> {
  const saved = {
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
  return fn().finally(() => {
    globalThis.fetch = saved.fetch;
    globalThis.AbortController = saved.AbortController;
    globalThis.Request = saved.Request;
    globalThis.Response = saved.Response;
    globalThis.Headers = saved.Headers;
    globalThis.ReadableStream = saved.ReadableStream;
  });
}

test("apiClient parses JSON and maps API errors", async () =>
  withNativeFetch(async () => {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(request) {
        const path = new URL(request.url).pathname;
        if (path === "/ok") return Response.json({ ok: true });
        return Response.json(
          { error: { code: "NOPE", message: "Not allowed" } },
          { status: 403 },
        );
      },
    });
    try {
      await expect(apiClient(`${server.url.origin}/ok`)).resolves.toEqual({
        ok: true,
      });
      const failure = await apiClient(`${server.url.origin}/fail`).catch(
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(ApiClientError);
      expect((failure as ApiClientError).status).toBe(403);
      expect((failure as ApiClientError).message).toBe("Not allowed");
    } finally {
      server.stop(true);
    }
  }));

test("apiClient timeout remains active while reading delayed response bodies", async () =>
  withNativeFetch(async () => {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch() {
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            await Bun.sleep(200);
            controller.enqueue(new TextEncoder().encode('{"ok":true}'));
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });
    try {
      const startedAt = performance.now();
      const failure = await apiClient(`${server.url.origin}/slow`, {
        timeoutMs: 30,
      }).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(ApiClientError);
      expect(performance.now() - startedAt).toBeLessThan(190);
    } finally {
      server.stop(true);
    }
  }));

test("apiClient propagates caller abort while reading response body", async () =>
  withNativeFetch(async () => {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch() {
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            await Bun.sleep(200);
            controller.enqueue(new TextEncoder().encode('{"ok":true}'));
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });
    try {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new Error("caller cancelled")), 20);
      const startedAt = performance.now();
      const failure = await apiClient(`${server.url.origin}/slow`, {
        timeoutMs: 5_000,
        signal: controller.signal,
      }).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(ApiClientError);
      expect((failure as ApiClientError).message).toBe("caller cancelled");
      expect(performance.now() - startedAt).toBeLessThan(190);
    } finally {
      server.stop(true);
    }
  }));
