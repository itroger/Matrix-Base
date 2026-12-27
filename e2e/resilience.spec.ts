import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { E2E_API_ORIGIN } from "./helpers";

function sseResponse(events: Array<{ event: string; data: unknown }>): string {
  return events
    .map((e) => `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`)
    .join("");
}

test("live API status, keyword search, and semantic search return healthy responses", async ({
  request,
}) => {
  const statusRes = await request.get(`${E2E_API_ORIGIN}/api/v1/status`);
  expect(statusRes.status()).toBe(200);
  const status = (await statusRes.json()) as {
    status: string;
    dependencies: Array<{ name: string; status: string }>;
  };
  expect(["ok", "degraded"]).toContain(status.status);
  expect(
    status.dependencies.find((dep) => dep.name === "postgresql")?.status,
  ).toBe("ok");

  const searchRes = await request.get(
    `${E2E_API_ORIGIN}/api/v1/search?q=NVIDIA&limit=5`,
  );
  expect(searchRes.status()).toBe(200);
  const searchBody = (await searchRes.json()) as {
    items: Array<{ href?: string }>;
  };
  expect(searchBody.items.length).toBeGreaterThan(0);

  const boardSearchRes = await request.get(
    `${E2E_API_ORIGIN}/api/v1/search?q=ROG%20MAXIMUS&limit=5`,
  );
  expect(boardSearchRes.status()).toBe(200);
  const boardSearchBody = (await boardSearchRes.json()) as {
    items: Array<{ href?: string }>;
  };
  expect(
    boardSearchBody.items.some((item) =>
      item.href?.startsWith("/hardware/asus/"),
    ),
  ).toBe(true);

  const semanticRes = await request.get(
    `${E2E_API_ORIGIN}/api/v1/search/semantic?q=NVIDIA+B200&limit=5`,
  );
  expect(semanticRes.status()).toBe(200);
  const semanticBody = (await semanticRes.json()) as { items: unknown[] };
  expect(
    semanticBody.items.length,
    "Expected semantic_documents to be indexed with the same EMBEDDING_PROVIDER used by Playwright (run bun run semantic:reindex)",
  ).toBeGreaterThan(0);
});

test("assistant streams Markdown, math, Mermaid, citations, multi-turn history, controls, and fails closed on outages", async ({
  page,
}) => {
  const citation = {
    type: "hardware",
    recordId: "6893a11d-2e73-564b-8bbf-d7c00c2c0ebf",
    slug: "nvidia-b200-sxm",
    title: "NVIDIA B200 SXM",
    subtitle: "NVIDIA · NVIDIA Blackwell",
    summary: "180 GB HBM3e · 8000 GB/s bandwidth · 1000 W board power",
    href: "/hardware/nvidia-b200-sxm",
  };
  const answer = [
    "NVIDIA B200 SXM features **180 GB HBM3e** ($8000\\text{ GB/s}$) [1].",
    "",
    "```mermaid",
    "graph LR",
    "  HBM[HBM3e] --> GPU[B200]",
    "```",
  ].join("\n");

  const requestBodies: Array<{
    question: string;
    history?: Array<{ role: string; content: string }>;
  }> = [];

  await page.route("**/api/v1/assistant/stream", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as {
      question: string;
      history?: Array<{ role: string; content: string }>;
    };
    requestBodies.push(body);
    const reqId = `e2e-${requestBodies.length}`;
    await route.fulfill({
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
      body: sseResponse([
        {
          event: "response.created",
          data: {
            id: reqId,
            requestId: reqId,
            model: "mlx-vlm:gemma",
            createdAt: "2026-12-27T10:00:00.000Z",
          },
        },
        {
          event: "citations",
          data: {
            requestId: reqId,
            citations: [citation],
            grounded: true,
            validated: false,
          },
        },
        {
          event: "response.output_text.delta",
          data: { id: reqId, requestId: reqId, delta: answer },
        },
        {
          event: "citations",
          data: {
            requestId: reqId,
            citations: [citation],
            grounded: true,
            validated: true,
            referenced: [1],
          },
        },
        {
          event: "response.completed",
          data: {
            id: reqId,
            requestId: reqId,
            answer,
            citations: [citation],
            grounded: true,
            citationValidation: { valid: true, referenced: [1], invalid: [] },
            metrics: {
              retrievalMs: 5,
              modelFirstTokenMs: 40,
              baseFirstDeltaForwardMs: 4,
              totalDurationMs: 80,
            },
          },
        },
      ]),
    });
  });

  await page.goto("/assistant");
  const input = page.getByRole("textbox", { name: "Ask the Matrix assistant" });
  await input.fill("What memory does the NVIDIA B200 SXM use?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  await expect(
    page.getByRole("heading", { name: "Grounded Answer" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-streamdown="strong"]', { hasText: "180 GB HBM3e" }),
  ).toBeVisible();
  await expect(page.locator(".katex").first()).toBeVisible();
  await expect(page.locator('[data-streamdown="mermaid-block"]')).toBeVisible();
  await expect(page.getByText("Citations verified")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /NVIDIA B200 SXM/ }),
  ).toBeVisible();

  // Copy & Regenerate controls visible
  await expect(
    page.getByRole("button", { name: "Copy", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Regenerate" }).click();
  await expect.poll(() => requestBodies.length).toBe(2);
  expect(requestBodies[1]?.history).toBeUndefined();

  // Multi-turn follow-up sends history
  await input.fill("How fast is the bandwidth?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect.poll(() => requestBodies.length).toBe(3);
  expect(requestBodies[2]?.history?.length).toBe(2);
  expect(requestBodies[2]?.history?.[0]?.role).toBe("user");
  expect(requestBodies[2]?.history?.[1]?.role).toBe("assistant");

  await page.unrouteAll({ behavior: "ignoreErrors" });

  // Fail-closed 503 outage
  await page.route("**/api/v1/assistant/stream", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          code: "AI_UNAVAILABLE",
          message: "AI assistant is not configured",
        },
      }),
    });
  });
  await page.goto("/assistant");
  await page
    .getByRole("textbox", { name: "Ask the Matrix assistant" })
    .fill("What memory does the NVIDIA B200 SXM use?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(
    page.getByText("Assistant is currently unavailable"),
  ).toBeVisible();
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("assistant stream stops mid-generation when the user clicks Stop in Chromium", async ({
  page,
}) => {
  let releaseSecondChunk: (() => void) | undefined;
  let markFirstChunkSent: (() => void) | undefined;
  const firstChunkSent = new Promise<void>((resolve) => {
    markFirstChunkSent = resolve;
  });
  let clientAborted = false;

  const mockServer = createServer((req, res) => {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "content-type, accept",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      ...corsHeaders,
    });
    res.on("close", () => {
      if (!res.writableEnded) {
        clientAborted = true;
        releaseSecondChunk?.();
      }
    });
    res.write(
      `event: response.created\ndata: ${JSON.stringify({
        id: "stop-stream-1",
        requestId: "req-stop-stream-1",
        createdAt: "2026-12-27T10:00:00.000Z",
      })}\n\n`,
    );
    res.write(
      `event: response.output_text.delta\ndata: ${JSON.stringify({
        id: "stop-stream-1",
        requestId: "req-stop-stream-1",
        delta: "First streamed chunk stays visible",
      })}\n\n`,
    );
    markFirstChunkSent?.();
    void (async () => {
      await new Promise<void>((resolve) => {
        releaseSecondChunk = resolve;
        if (clientAborted) resolve();
      });
      if (clientAborted || res.writableEnded || res.destroyed) return;
      res.write(
        `event: response.output_text.delta\ndata: ${JSON.stringify({
          id: "stop-stream-1",
          requestId: "req-stop-stream-1",
          delta: " second chunk should not render",
        })}\n\n`,
      );
      res.write(
        `event: response.completed\ndata: ${JSON.stringify({
          id: "stop-stream-1",
          requestId: "req-stop-stream-1",
          answer:
            "First streamed chunk stays visible second chunk should not render",
          citations: [],
          grounded: false,
          metrics: { retrievalMs: 1, modelFirstTokenMs: 2, totalDurationMs: 3 },
        })}\n\n`,
      );
      res.end();
    })();
  });

  await new Promise<void>((resolve) =>
    mockServer.listen(0, "127.0.0.1", resolve),
  );
  const port = (mockServer.address() as AddressInfo).port;
  const mockUrl = `http://127.0.0.1:${port}/api/v1/assistant/stream`;
  await page.route("**/api/v1/assistant/stream", async (route) => {
    await route.continue({ url: mockUrl });
  });

  try {
    await page.goto("/assistant");
    const input = page.getByRole("textbox", {
      name: "Ask the Matrix assistant",
    });
    await input.fill("Stream a long answer");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await firstChunkSent;
    await expect(
      page.getByText("First streamed chunk stays visible"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByText("Stopped", { exact: true })).toBeVisible();
    await expect(
      page.getByText("First streamed chunk stays visible"),
    ).toBeVisible();
    await expect(page.getByText(/second chunk should not render/)).toHaveCount(
      0,
    );
    await expect.poll(() => clientAborted).toBe(true);
  } finally {
    releaseSecondChunk?.();
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});
