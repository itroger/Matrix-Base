import { expect, test } from "@playwright/test";
import {
  cleanupE2e,
  E2E_API_ORIGIN,
  E2E_SUBMITTER_TOKEN,
  E2E_WEB_ORIGIN,
  promoteReviewer,
} from "./helpers";

test("reviewer signs in, comments, verifies, publishes and audits a technology", async ({
  page,
  context,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `e2e-reviewer-${suffix}@matrixbase.test`;
  const password = "StrongE2EPassword!2026";
  const technologyId = crypto.randomUUID();
  const sourceId = crypto.randomUUID();
  const slug = `e2e-tech-${suffix}`;
  const name = `E2E Technology ${suffix}`;
  const revisionIds: string[] = [];
  const source = {
    id: sourceId,
    kind: "official",
    publisher: "E2E Fixture",
    url: "https://example.org/e2e/review",
    retrievedAt: "2026-01-01T00:00:00.000Z",
    locator: "E2E review fixture",
  };
  const fields: [string, string][] = [
    ["name", name],
    ["slug", slug],
    ["category", "Interconnect"],
    ["summary", "Verified E2E technology fixture."],
  ];

  try {
    for (const [field, value] of fields) {
      const response = await page.request.post(
        `${E2E_API_ORIGIN}/api/v1/revisions`,
        {
          headers: {
            authorization: `Bearer ${E2E_SUBMITTER_TOKEN}`,
            "content-type": "application/json",
          },
          data: {
            entity: "technology",
            recordId: technologyId,
            field,
            value,
            rawValue: value,
            source,
          },
        },
      );
      expect(response.status()).toBe(201);
      const body = (await response.json()) as { id: string };
      revisionIds.push(body.id);
    }

    const signup = await context.request.post(
      `${E2E_WEB_ORIGIN}/api/auth/sign-up/email`,
      {
        headers: {
          origin: E2E_WEB_ORIGIN,
          "content-type": "application/json",
        },
        data: { name: "E2E Reviewer", email, password },
      },
    );
    expect(signup.ok()).toBeTruthy();
    promoteReviewer(email);

    await page.goto("/review");
    await expect(page.getByText(email)).toBeVisible();
    await page.getByRole("button", { name: /^All \(/ }).click();

    const search = page.getByPlaceholder(
      "Search by entity, field, record UUID, raw claim, or publisher…",
    );
    await search.fill(technologyId);

    const nameRow = page.locator("tbody tr", { hasText: "technology.name" });
    await expect(nameRow).toHaveCount(1);
    await expect(nameRow.getByText(name).first()).toBeVisible();

    await nameRow.getByRole("button", { name: "Comments" }).click();
    await nameRow
      .getByPlaceholder("Add a review comment…")
      .fill(`Looks good ${suffix}`);
    await nameRow.getByRole("button", { name: "Post comment" }).click();
    await expect(nameRow.getByText(`Looks good ${suffix}`)).toBeVisible();

    for (const [field] of fields) {
      const targetRow = page.locator("tbody tr", {
        hasText: `technology.${field}`,
      });
      await expect(targetRow).toHaveCount(1);
      await targetRow.getByRole("button", { name: "Verify" }).click();
      await expect(
        targetRow.getByText("Verified", { exact: true }),
      ).toBeVisible();
    }

    await page
      .locator("tbody tr", { hasText: "technology.name" })
      .getByRole("button", { name: "Publish record" })
      .click();
    await expect(page.getByText(/Published technology/)).toBeVisible();

    await page.goto(`/technologies/${slug}`);
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Verified E2E technology fixture.").first(),
    ).toBeVisible();

    await page.goto("/audit");
    await expect(
      page.getByRole("heading", { name: "Audit Log" }),
    ).toBeVisible();
    await expect(
      page.locator("tbody").getByText("record.publish").first(),
    ).toBeVisible();
  } finally {
    try {
      cleanupE2e({
        technologyId,
        revisionIds,
        sourceId,
        email,
      });
    } catch (error) {
      console.error("E2E cleanup failed", error);
    }
  }
});
