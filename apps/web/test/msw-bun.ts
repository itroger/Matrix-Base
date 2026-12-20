/**
 * MSW's Node server intercepts absolute fetch URLs under Bun, while browser-like
 * components use same-origin relative paths. Install this after `server.listen`
 * so relative requests resolve against a local origin before reaching MSW.
 */
export function installRelativeFetchBase(
  baseUrl = "http://localhost:3000",
): () => void {
  const patchedFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === "string" && input.startsWith("/")) {
      return patchedFetch(new URL(input, baseUrl).toString(), init);
    }
    if (input instanceof URL && input.origin === "null") {
      return patchedFetch(
        new URL(`${input.pathname}${input.search}`, baseUrl).toString(),
        init,
      );
    }
    return patchedFetch(input, init);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = patchedFetch;
  };
}
