import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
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

const { AssistantDrawer } = await import("./assistant-drawer");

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

function sseFrame(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

test("AssistantDrawer supports streaming, stop, reset, and multi-turn messages", async () => {
  let calls = 0;
  server.use(
    http.post("*/api/v1/assistant/stream", async ({ request }) => {
      calls += 1;
      const body = (await request.json()) as { question: string };
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            sseFrame("response.output_text.delta", {
              id: `d-${calls}`,
              requestId: `req-${calls}`,
              delta: `Drawer reply ${calls}: ${body.question} [1].`,
            }),
          );
          if (calls === 2) {
            return; // hold open to test Stop
          }
          controller.enqueue(
            sseFrame("response.completed", {
              id: `d-${calls}`,
              requestId: `req-${calls}`,
              answer: `Drawer reply ${calls}: ${body.question} [1].`,
              citations: [],
              grounded: false,
              metrics: { retrievalMs: 1, totalDurationMs: 5 },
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
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AssistantDrawer open onClose={() => {}} />
    </NextIntlClientProvider>,
  );

  const input = screen.getByRole("textbox", {
    name: "Ask the Matrix assistant",
  });
  await user.type(input, "First question");
  await user.click(screen.getByRole("button", { name: "Ask" }));
  expect(
    await screen.findByText(/Drawer reply 1: First question \[1\]\./),
  ).toBeTruthy();

  const dockedInput = screen.getByRole("textbox", {
    name: "Ask the Matrix assistant",
  });
  await user.type(dockedInput, "Second question");
  await user.click(screen.getByRole("button", { name: "Ask" }));
  expect(
    await screen.findByText(/Drawer reply 2: Second question \[1\]\./),
  ).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Stop" }));
  expect(await screen.findByText("Stopped")).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "New chat" }));
  expect(screen.queryByText(/Drawer reply 1/)).toBeNull();
});
