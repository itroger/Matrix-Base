import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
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

const { SearchWorkbench } = await import("./search-workbench");

const server = setupServer();
const requests: string[] = [];

let restoreFetch: (() => void) | undefined;

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  restoreFetch = installRelativeFetchBase();
});
afterEach(() => {
  cleanup();
  requests.length = 0;
  server.resetHandlers();
});
afterAll(() => {
  restoreFetch?.();
  server.close();
});

function renderWorkbench() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NuqsTestingAdapter hasMemory>
      <NextIntlClientProvider locale="en" messages={messages}>
        <QueryClientProvider client={client}>
          <SearchWorkbench initialQuery="" initialType="all" />
        </QueryClientProvider>
      </NextIntlClientProvider>
    </NuqsTestingAdapter>,
  );
}

test("SearchWorkbench queries MSW and renders type-filtered results", async () => {
  server.use(
    http.get("*/api/v1/search", ({ request }) => {
      const url = new URL(request.url);
      requests.push(url.search);
      const type = url.searchParams.get("type");
      if (type === "article") {
        return HttpResponse.json({
          query: url.searchParams.get("q") ?? "",
          items: [
            {
              type: "article",
              recordId: crypto.randomUUID(),
              slug: "understanding-hbm",
              title: "Understanding HBM",
              subtitle: "MatrixBase Editorial · 2026-02-01",
              summary: "How stacked DRAM changes accelerator design.",
              href: "/articles/understanding-hbm",
            },
          ],
          total: 1,
          limit: 20,
          offset: 0,
        });
      }
      return HttpResponse.json({
        query: url.searchParams.get("q") ?? "",
        items: [
          {
            type: "technology",
            recordId: crypto.randomUUID(),
            slug: "high-bandwidth-memory",
            title: "High Bandwidth Memory",
            subtitle: "Memory",
            summary: "Stacked DRAM for accelerators.",
            href: "/technologies/high-bandwidth-memory",
          },
        ],
        total: 1,
        limit: 20,
        offset: 0,
      });
    }),
  );

  const user = userEvent.setup();
  renderWorkbench();
  const input = screen.getByRole("searchbox", {
    name: /search published catalog/i,
  });
  await user.type(input, "hbm");

  const resultLink = await screen.findByRole("link", {
    name: /High Bandwidth Memory/i,
  });
  expect(resultLink.getAttribute("href")).toBe(
    "/technologies/high-bandwidth-memory",
  );
  expect(requests.some((query) => query.includes("q=hbm"))).toBe(true);

  await user.click(screen.getByRole("button", { name: "Articles" }));
  const articleLink = await screen.findByRole("link", {
    name: /Understanding HBM/i,
  });
  expect(articleLink.getAttribute("href")).toBe("/articles/understanding-hbm");
  expect(
    requests.some(
      (query) => query.includes("q=hbm") && query.includes("type=article"),
    ),
  ).toBe(true);
});
