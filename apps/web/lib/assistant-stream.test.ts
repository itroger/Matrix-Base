import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { installRelativeFetchBase } from "../test/msw-bun";
import {
  type AssistantClientStreamEvent,
  AssistantStreamError,
  streamAssistantAnswer,
} from "./assistant-stream";

const server = setupServer();
let restoreFetch: (() => void) | undefined;

beforeAll(() => {
  restoreFetch = installRelativeFetchBase(server);
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  restoreFetch?.();
});

const encoder = new TextEncoder();

test("streamAssistantAnswer decodes split multi-byte UTF-8 Chinese and CRLF frames", async () => {
  server.use(
    http.post("*/api/v1/assistant/stream", () => {
      const payload =
        `event: response.created\r\n` +
        `data: ${JSON.stringify({ id: "r1", requestId: "req-1", createdAt: "2026-12-27T10:00:00.000Z" })}\r\n\r\n` +
        `: keepalive\r\n\r\n` +
        `event: response.output_text.delta\r\n` +
        `data: ${JSON.stringify({ id: "r1", requestId: "req-1", delta: "显存容量为 180 GB [1]。" })}\r\n\r\n` +
        `event: response.completed\r\n` +
        `data: ${JSON.stringify({
          id: "r1",
          requestId: "req-1",
          answer: "显存容量为 180 GB [1]。",
          citations: [],
          grounded: true,
          metrics: {
            retrievalMs: 2,
            modelFirstTokenMs: 12,
            totalDurationMs: 25,
          },
        })}\r\n\r\n`;
      const bytes = encoder.encode(payload);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          for (let i = 0; i < bytes.length; i += 3) {
            controller.enqueue(bytes.slice(i, i + 3));
          }
          controller.close();
        },
      });
      return new HttpResponse(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      });
    }),
  );

  const events: AssistantClientStreamEvent[] = [];
  await streamAssistantAnswer({
    question: "B200 显存多少？",
    onEvent: (event) => events.push(event),
  });
  expect(events.map((e) => e.event)).toEqual([
    "response.created",
    "response.output_text.delta",
    "response.completed",
  ]);
  const delta = events[1];
  expect(delta?.event).toBe("response.output_text.delta");
  if (delta?.event === "response.output_text.delta") {
    expect(delta.data.delta).toBe("显存容量为 180 GB [1]。");
    expect(delta.data.delta).not.toContain("\uFFFD");
  }
});

test("streamAssistantAnswer surfaces pre-stream HTTP errors and unexpected EOF as AssistantStreamError", async () => {
  server.use(
    http.post("*/api/v1/assistant/stream", () =>
      HttpResponse.json(
        { error: { code: "AI_UNAVAILABLE", message: "offline" } },
        { status: 503 },
      ),
    ),
  );
  const httpErr = await streamAssistantAnswer({
    question: "HBM?",
    onEvent: () => {},
  }).catch((err: unknown) => err);
  expect(httpErr).toBeInstanceOf(AssistantStreamError);
  expect((httpErr as AssistantStreamError).status).toBe(503);
  expect((httpErr as AssistantStreamError).code).toBe("AI_UNAVAILABLE");

  server.use(
    http.post("*/api/v1/assistant/stream", () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              `event: response.created\ndata: ${JSON.stringify({ id: "r2", requestId: "req-2", createdAt: "2026-12-27T10:00:00.000Z" })}\n\n`,
            ),
          );
          controller.close();
        },
      });
      return new HttpResponse(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }),
  );
  const eofErr = await streamAssistantAnswer({
    question: "HBM?",
    onEvent: () => {},
  }).catch((err: unknown) => err);
  expect(eofErr).toBeInstanceOf(AssistantStreamError);
  expect((eofErr as AssistantStreamError).code).toBe("NETWORK_ERROR");
});

test("streamAssistantAnswer exits promptly on abort signal", async () => {
  server.use(
    http.post("*/api/v1/assistant/stream", () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              `event: response.output_text.delta\ndata: ${JSON.stringify({ id: "r3", requestId: "req-3", delta: "first " })}\n\n`,
            ),
          );
        },
      });
      return new HttpResponse(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }),
  );

  const controller = new AbortController();
  const seen: string[] = [];
  await streamAssistantAnswer({
    question: "wait",
    signal: controller.signal,
    onEvent: (event) => {
      if (event.event === "response.output_text.delta") {
        seen.push(event.data.delta);
        controller.abort();
      }
    },
  });
  expect(seen).toEqual(["first "]);
});
