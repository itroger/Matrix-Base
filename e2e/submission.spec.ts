import { expect, test } from "@playwright/test";
import { cleanupE2e, E2E_API_ORIGIN, E2E_WEB_ORIGIN } from "./helpers";

interface RevisionItem {
  id: string;
  recordId: string;
  field: string;
  value: unknown;
  source: { id: string };
}

test("submitter creates technology and market observation drafts with source evidence", async ({
  page,
  context,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `e2e-submitter-${suffix}@matrixbase.test`;
  const password = "StrongE2EPassword!2026";
  const revisionIds: string[] = [];
  const sourceIds: string[] = [];
  const recordIds: string[] = [];
  let technologyId: string | undefined;

  try {
    const signup = await context.request.post(
      `${E2E_WEB_ORIGIN}/api/auth/sign-up/email`,
      {
        headers: {
          origin: E2E_WEB_ORIGIN,
          "content-type": "application/json",
        },
        data: { name: "E2E Submitter", email, password },
      },
    );
    expect(signup.ok()).toBeTruthy();

    await page.goto("/submit");
    await expect(
      page.getByRole("heading", { name: "Submit Content Draft" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Article", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");

    // 1. Technology draft with frozen source evidence.
    await page.getByRole("button", { name: "Technology", exact: true }).click();
    await expect(
      page.getByText(/Submit a technology record draft/i),
    ).toBeVisible();
    const techName = `E2E Draft Technology ${suffix}`;
    const techSlug = `e2e-draft-tech-${suffix}`;
    const techSummary = `Draft technology summary ${suffix}.`;
    await page.getByLabel("Name").fill(techName);
    await page.getByLabel("Slug").fill(techSlug);
    await page.getByLabel("Category").fill("Interconnect");
    await page.getByLabel("Summary").fill(techSummary);
    await page.getByLabel("Source Publisher").fill("E2E Submission Source");
    await page
      .getByLabel("Source URL")
      .fill("https://example.org/e2e/submission-tech");
    await page.getByLabel("Source Locator").fill("Technology draft fixture");
    await page
      .getByRole("button", { name: "Submit pending revisions" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Draft submitted for review" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Submitted 4 pending field revisions/i),
    ).toBeVisible();

    const techRevisionsResponse = await page.request.get(
      `${E2E_API_ORIGIN}/api/v1/revisions?entity=technology`,
    );
    expect(techRevisionsResponse.ok()).toBeTruthy();
    const techRevisions = (
      (await techRevisionsResponse.json()) as { items: RevisionItem[] }
    ).items.filter(
      (item) => item.value === techSummary && item.source.id !== undefined,
    );
    expect(techRevisions).toHaveLength(1);
    technologyId = techRevisions[0]?.recordId;
    if (technologyId) recordIds.push(technologyId);
    const techRecordRevisions = (
      (await techRevisionsResponse.json()) as { items: RevisionItem[] }
    ).items.filter((item) => item.recordId === technologyId);
    expect(techRecordRevisions.map((item) => item.field).sort()).toEqual([
      "category",
      "name",
      "slug",
      "summary",
    ]);
    revisionIds.push(...techRecordRevisions.map((item) => item.id));
    if (techRecordRevisions[0]?.source.id) {
      sourceIds.push(techRecordRevisions[0].source.id);
    }

    // 2. Market observation draft on the same workbench.
    await page.getByRole("button", { name: "Submit another draft" }).click();
    await page
      .getByRole("button", { name: "Market observation", exact: true })
      .click();
    await expect(
      page.getByText(/Submit a dated MDX market observation draft/i),
    ).toBeVisible();
    const marketTitle = `E2E Market Note ${suffix}`;
    const marketSlug = `e2e-market-note-${suffix}`;
    const marketSummary = `Market observation summary ${suffix}.`;
    await page.getByLabel("Title").fill(marketTitle);
    await page.getByLabel("Slug").fill(marketSlug);
    await page.getByLabel("Topic").fill("Supply");
    await page.getByLabel("Summary").fill(marketSummary);
    await page.getByLabel("MDX Body").fill("## Observation\n\nDraft body.");
    await page.getByLabel("Analyst").fill("E2E Analyst");
    await page.getByLabel("Observed On").fill("2026-05-30");
    await page.getByLabel("Source Publisher").fill("E2E Submission Source");
    await page
      .getByLabel("Source URL")
      .fill("https://example.org/e2e/submission-market");
    await page.getByLabel("Source Locator").fill("Market draft fixture");
    await page
      .getByRole("button", { name: "Submit pending revisions" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Draft submitted for review" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Submitted 7 pending field revisions/i),
    ).toBeVisible();

    const marketRevisionsResponse = await page.request.get(
      `${E2E_API_ORIGIN}/api/v1/revisions?entity=marketObservation`,
    );
    expect(marketRevisionsResponse.ok()).toBeTruthy();
    const marketItems = (
      (await marketRevisionsResponse.json()) as { items: RevisionItem[] }
    ).items.filter((item) => item.value === marketSummary);
    expect(marketItems).toHaveLength(1);
    const marketRecordId = marketItems[0]?.recordId;
    if (marketRecordId) recordIds.push(marketRecordId);
    const marketRecordRevisions = (
      (await marketRevisionsResponse.json()) as { items: RevisionItem[] }
    ).items.filter((item) => item.recordId === marketRecordId);
    expect(marketRecordRevisions.map((item) => item.field).sort()).toEqual([
      "analyst",
      "body",
      "observedOn",
      "slug",
      "summary",
      "title",
      "topic",
    ]);
    revisionIds.push(...marketRecordRevisions.map((item) => item.id));
    if (marketRecordRevisions[0]?.source.id) {
      sourceIds.push(marketRecordRevisions[0].source.id);
    }
  } finally {
    try {
      cleanupE2e({
        technologyId,
        recordIds,
        revisionIds,
        sourceIds,
        email,
      });
    } catch (error) {
      console.error("E2E cleanup failed", error);
    }
  }
});
