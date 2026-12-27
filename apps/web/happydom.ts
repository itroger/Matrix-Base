import { GlobalRegistrator } from "@happy-dom/global-registrator";

export const nativeFetch: typeof fetch = globalThis.fetch.bind(globalThis);
export const nativeAbortController = globalThis.AbortController;
export const nativeRequest = globalThis.Request;
export const nativeResponse = globalThis.Response;
export const nativeHeaders = globalThis.Headers;
export const nativeReadableStream = globalThis.ReadableStream;

GlobalRegistrator.register();
