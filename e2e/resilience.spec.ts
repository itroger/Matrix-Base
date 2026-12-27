import { expect, test } from "@playwright/test";
import { E2E_API_ORIGIN } from "./helpers";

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
  const searchBody = (await searchRes.json()) as { items: unknown[] };
  expect(searchBody.items.length).toBeGreaterThan(0);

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

test("assistant renders grounded answers with citations and fails closed on outages", async ({
  page,
}) => {
  await page.route("**/api/v1/assistant", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        answer: "NVIDIA B200 SXM features 180 GB HBM3e [1].",
        citations: [
          {
            type: "hardware",
            recordId: "6893a11d-2e73-564b-8bbf-d7c00c2c0ebf",
            slug: "nvidia-b200-sxm",
            title: "NVIDIA B200 SXM",
            subtitle: "NVIDIA · NVIDIA Blackwell",
            summary: "180 GB HBM3e · 8000 GB/s bandwidth · 1000 W board power",
            href: "/hardware/nvidia-b200-sxm",
          },
        ],
        grounded: true,
      }),
    });
  });
  await page.goto("/assistant");
  await page
    .getByRole("textbox", { name: "Ask the Matrix assistant" })
    .fill("What memory does the NVIDIA B200 SXM use?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Grounded Answer" }),
  ).toBeVisible();
  await expect(page.getByText("180 GB HBM3e [1].")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /NVIDIA B200 SXM/ }),
  ).toBeVisible();
  await page.unrouteAll({ behavior: "ignoreErrors" });

  await page.route("**/api/v1/assistant", async (route) => {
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
    page.getByRole("heading", { name: "Assistant is currently unavailable" }),
  ).toBeVisible();
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
