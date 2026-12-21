import { getResponse, type RequestHandler } from "msw";
import type { SetupServer } from "msw/node";

/**
 * MSW v3's Node interceptors rely on Node-specific internals (`_wrapHandle`)
 * that are not available in Bun's native `fetch`, and browser-like components
 * issue same-origin relative paths. Install this helper to resolve relative
 * URLs against a local origin and dispatch requests directly through MSW's
 * `getResponse` against the active `setupServer` handlers.
 */
export function installRelativeFetchBase(
  server?: SetupServer,
  baseUrl = "http://localhost:3000",
): () => void {
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    let resolvedInput: RequestInfo | URL = input;
    if (typeof input === "string" && input.startsWith("/")) {
      resolvedInput = new URL(input, baseUrl).toString();
    } else if (input instanceof URL && input.origin === "null") {
      resolvedInput = new URL(
        `${input.pathname}${input.search}`,
        baseUrl,
      ).toString();
    }

    if (server) {
      const request =
        resolvedInput instanceof Request
          ? resolvedInput
          : new Request(resolvedInput, init);
      const handlers = server.listHandlers() as RequestHandler[];
      const response = await getResponse(handlers, request);
      if (response) {
        return response;
      }
      throw new Error(`Unhandled request: ${request.method} ${request.url}`);
    }

    return originalFetch(resolvedInput, init);
  }) as typeof fetch;

  return () => {
    globalThis.fetch = originalFetch;
  };
}
