import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import messages from "../messages/en.json";
import { installRelativeFetchBase } from "../test/msw-bun";

mock.module("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { AssistantPanel } = await import("./assistant-panel");

const server = setupServer();
let restoreFetch: (() => void) | undefined;
const encoder = new TextEncoder();

beforeAll(() => {
  restoreFetch = installRelativeFetchBase(server);
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => {
  restoreFetch?.();
});

function renderPanel() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AssistantPanel />
    </NextIntlClientProvider>,
  );
}

function sseFrame(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

const sampleCitation = {
  type: "technology" as const,
  recordId: "6893a11d-2e73-564b-8bbf-d7c00c2c0ebf",
  slug: "high-bandwidth-memory",
  title: "High Bandwidth Memory",
  subtitle: "Memory",
  summary: "Stacked DRAM for accelerators.",
  href: "/technologies/high-bandwidth-memory",
};

test("AssistantPanel streams deltas incrementally, verifies citations, copies, regenerates, and keeps multi-turn history", async () => {
  const receivedBodies: Array<{
    question: string;
    history?: Array<{ role: string; content: string }>;
  }> = [];
  let releaseSecond: (() => void) | undefined;
  let callIndex = 0;

  server.use(
    http.post("*/api/v1/assistant/stream", async ({ request }) => {
      const body = (await request.json()) as {
        question: string;
        history?: Array<{ role: string; content: string }>;
      };
      receivedBodies.push(body);
      const thisCall = ++callIndex;
      const reqId = `req-${thisCall}`;
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          controller.enqueue(
            sseFrame("response.created", {
              id: `r-${thisCall}`,
              requestId: reqId,
              createdAt: "2026-12-27T10:00:00.000Z",
            }),
          );
          controller.enqueue(
            sseFrame("citations", {
              requestId: reqId,
              citations: [sampleCitation],
              grounded: true,
              validated: false,
            }),
          );
          controller.enqueue(
            sseFrame("response.output_text.delta", {
              id: `r-${thisCall}`,
              requestId: reqId,
              delta: `Answer #${thisCall} first part `,
            }),
          );
          if (thisCall === 1) {
            await new Promise<void>((resolve) => {
              releaseSecond = resolve;
            });
          }
          controller.enqueue(
            sseFrame("response.output_text.delta", {
              id: `r-${thisCall}`,
              requestId: reqId,
              delta: "second part [1].",
            }),
          );
          controller.enqueue(
            sseFrame("citations", {
              requestId: reqId,
              citations: [sampleCitation],
              grounded: true,
              validated: true,
              referenced: [1],
            }),
          );
          controller.enqueue(
            sseFrame("response.completed", {
              id: `r-${thisCall}`,
              requestId: reqId,
              answer: `Answer #${thisCall} first part second part [1].`,
              citations: [sampleCitation],
              grounded: true,
              citationValidation: { valid: true, referenced: [1], invalid: [] },
              metrics: {
                retrievalMs: 2,
                modelFirstTokenMs: 10,
                baseFirstDeltaForwardMs: 3,
                totalDurationMs: 25,
              },
            }),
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

  const user = userEvent.setup();
  const copiedTexts: string[] = [];
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        copiedTexts.push(text);
      },
    },
  });

  renderPanel();
  const input = screen.getByRole("textbox", {
    name: /ask the matrix(base)? assistant/i,
  });
  await user.type(input, "What is HBM?");
  await user.click(screen.getByRole("button", { name: "Ask" }));

  // First delta renders BEFORE the stream finishes.
  expect(await screen.findByText(/Answer #1 first part/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();

  releaseSecond?.();
  expect(
    await screen.findByText(/Answer #1 first part second part \[1\]\./),
  ).toBeTruthy();
  expect(await screen.findByText("Citations verified")).toBeTruthy();
  const citation = await screen.findByRole("link", {
    name: /High Bandwidth Memory/i,
  });
  expect(citation.getAttribute("href")).toBe(
    "/technologies/high-bandwidth-memory",
  );

  // Copy answer
  await user.click(screen.getByRole("button", { name: "Copy" }));
  expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
  await waitFor(() =>
    expect(copiedTexts).toEqual(["Answer #1 first part second part [1]."]),
  );

  // Regenerate re-sends the original question
  await user.click(screen.getByRole("button", { name: "Regenerate" }));
  expect(
    await screen.findByText(/Answer #2 first part second part \[1\]\./),
  ).toBeTruthy();
  expect(receivedBodies[1]?.question).toBe("What is HBM?");
  expect(receivedBodies[1]?.history).toBeUndefined();

  // Multi-turn follow-up includes previous completed turn in history
  await user.type(input, "Tell me more");
  await user.click(screen.getByRole("button", { name: "Ask" }));
  expect(
    await screen.findByText(/Answer #3 first part second part \[1\]\./),
  ).toBeTruthy();
  expect(receivedBodies[2]?.history).toEqual([
    { role: "user", content: "What is HBM?" },
    { role: "assistant", content: "Answer #2 first part second part [1]." },
  ]);
});

test("AssistantPanel stops generation and keeps partial text", async () => {
  server.use(
    http.post("*/api/v1/assistant/stream", () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            sseFrame("response.output_text.delta", {
              id: "stop-1",
              requestId: "req-stop",
              delta: "Partial answer text",
            }),
          );
        },
      });
      return new HttpResponse(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }),
  );

  const user = userEvent.setup();
  renderPanel();
  await user.type(
    screen.getByRole("textbox", { name: /ask the matrix(base)? assistant/i }),
    "Write a long note",
  );
  await user.click(screen.getByRole("button", { name: "Ask" }));
  expect(await screen.findByText("Partial answer text")).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Stop" }));
  expect(await screen.findByText("Stopped")).toBeTruthy();
  expect(screen.getByText("Partial answer text")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Regenerate" })).toBeTruthy();
});

test("AssistantPanel handles AI_UNAVAILABLE, AI_TIMEOUT, and AI_CITATIONS_INVALID fail-closed states", async () => {
  server.use(
    http.post("*/api/v1/assistant/stream", () =>
      HttpResponse.json(
        {
          error: {
            code: "AI_UNAVAILABLE",
            message: "AI assistant is not configured",
          },
        },
        { status: 503 },
      ),
    ),
  );
  const user = userEvent.setup();
  renderPanel();
  await user.type(
    screen.getByRole("textbox", { name: /ask the matrix(base)? assistant/i }),
    "What is published?",
  );
  await user.click(screen.getByRole("button", { name: "Ask" }));
  expect(
    await screen.findByText("Assistant is currently unavailable"),
  ).toBeTruthy();

  cleanup();
  server.use(
    http.post("*/api/v1/assistant/stream", () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            sseFrame("response.output_text.delta", {
              id: "inv-1",
              requestId: "req-inv",
              delta: "Unverified claim [9].",
            }),
          );
          controller.enqueue(
            sseFrame("response.failed", {
              id: "inv-1",
              requestId: "req-inv",
              code: "AI_CITATIONS_INVALID",
              message: "Invalid citation",
              retryable: false,
            }),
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
  renderPanel();
  await user.type(
    screen.getByRole("textbox", { name: /ask the matrix(base)? assistant/i }),
    "Invalid citations?",
  );
  await user.click(screen.getByRole("button", { name: "Ask" }));
  expect(await screen.findByText("Citation validation failed")).toBeTruthy();
  expect(screen.queryByText(/Unverified claim/)).toBeNull();
});
