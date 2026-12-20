import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

const { AssistantPanel } = await import("./assistant-panel");

const server = setupServer();
let restoreFetch: (() => void) | undefined;

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  restoreFetch = installRelativeFetchBase();
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => {
  restoreFetch?.();
  server.close();
});

function renderPanel() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <AssistantPanel />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

test("AssistantPanel submits questions and renders grounded citations", async () => {
  server.use(
    http.post("*/api/v1/assistant", async ({ request }) => {
      const body = (await request.json()) as { question: string };
      return HttpResponse.json({
        answer: `Grounded answer for: ${body.question} [1]`,
        citations: [
          {
            type: "benchmark",
            recordId: crypto.randomUUID(),
            slug: "mlperf-inference-v5-0-llama2-70b-offline",
            title: "MLPerf Inference v5.0 Datacenter Llama 2 70B Offline",
            subtitle: "Version 5.0 · Offline throughput (tokens/s)",
            summary: "1 verified result across 1 scope",
            href: "/benchmarks/mlperf-inference-v5-0-llama2-70b-offline",
          },
        ],
        grounded: true,
      });
    }),
  );

  const user = userEvent.setup();
  renderPanel();
  const input = screen.getByRole("textbox", {
    name: /ask the matrixbase assistant/i,
  });
  await user.type(input, "What did MLPerf report?");
  await user.click(screen.getByRole("button", { name: "Ask" }));

  expect(
    await screen.findByText(/Grounded answer for: What did MLPerf report\?/),
  ).toBeTruthy();
  const citation = await screen.findByRole("link", {
    name: /MLPerf Inference v5.0 Datacenter Llama 2 70B Offline/i,
  });
  expect(citation.getAttribute("href")).toBe(
    "/benchmarks/mlperf-inference-v5-0-llama2-70b-offline",
  );
});

test("AssistantPanel shows the fail-closed unavailable state", async () => {
  server.use(
    http.post("*/api/v1/assistant", () =>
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
    screen.getByRole("textbox", { name: /ask the matrixbase assistant/i }),
    "What is published?",
  );
  await user.click(screen.getByRole("button", { name: "Ask" }));
  expect(
    await screen.findByText("Assistant is currently unavailable"),
  ).toBeTruthy();
});
