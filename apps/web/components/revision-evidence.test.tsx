import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { NextIntlClientProvider } from "next-intl";
import messages from "../messages/en.json";
import { installRelativeFetchBase } from "../test/msw-bun";
import { RevisionEvidence } from "./revision-evidence";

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

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

function renderEvidence(revisionId: string) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={makeClient()}>
        <RevisionEvidence revisionId={revisionId} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

test("RevisionEvidence renders archived evidence links from the API", async () => {
  const revisionId = crypto.randomUUID();
  const artifactId = crypto.randomUUID();
  server.use(
    http.get("*/api/v1/revisions/:id/evidence", () =>
      HttpResponse.json({
        items: [
          {
            id: artifactId,
            revisionId,
            sha256: "a".repeat(64),
            byteSize: 2048,
            mediaType: "text/plain",
            originalFilename: "snapshot.txt",
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      }),
    ),
  );

  renderEvidence(revisionId);

  const link = await screen.findByRole("link", {
    name: /snapshot\.txt/,
  });
  expect(link.getAttribute("href")).toBe(`/api/v1/evidence/${artifactId}`);
  expect(link.textContent).toContain("2,048 B");
});

test("RevisionEvidence stays hidden when the revision has no artifacts", async () => {
  let requested = false;
  server.use(
    http.get("*/api/v1/revisions/:id/evidence", () => {
      requested = true;
      return HttpResponse.json({ items: [] });
    }),
  );
  const { container } = renderEvidence(crypto.randomUUID());
  await waitFor(() => expect(requested).toBe(true));
  expect(container.textContent).toBe("");
});
