import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import {
  cleanupE2e,
  E2E_API_ORIGIN,
  E2E_SUBMITTER_TOKEN,
  E2E_WEB_ORIGIN,
  promoteReviewer,
} from "./helpers";

interface RevisionItem {
  id: string;
  recordId: string;
  field: string;
  value: unknown;
  status?: string;
  review: { status: string };
  source: { id: string };
}

const PASSWORD = "StrongE2EPassword!2026";

async function signUp(
  context: BrowserContext,
  email: string,
  name: string,
): Promise<void> {
  const response = await context.request.post(
    `${E2E_WEB_ORIGIN}/api/auth/sign-up/email`,
    {
      headers: {
        origin: E2E_WEB_ORIGIN,
        "content-type": "application/json",
      },
      data: { name, email, password: PASSWORD },
    },
  );
  expect(response.ok()).toBeTruthy();
}

function makeSource(publisher: string, locator: string) {
  return {
    id: crypto.randomUUID(),
    kind: "official" as const,
    publisher,
    url: `https://example.org/e2e/${crypto.randomUUID()}`,
    retrievedAt: "2026-01-01T00:00:00.000Z",
    locator,
  };
}

async function createPendingRevision(
  request: Page["request"],
  entity: "technology",
  recordId: string,
  field: string,
  value: string,
  source: { id: string },
): Promise<{ id: string }> {
  const response = await request.post(`${E2E_API_ORIGIN}/api/v1/revisions`, {
    headers: {
      authorization: `Bearer ${E2E_SUBMITTER_TOKEN}`,
      "content-type": "application/json",
    },
    data: {
      entity,
      recordId,
      field,
      value,
      rawValue: value,
      source,
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as { id: string };
}

async function listRevisions(
  page: Page,
  query: string,
): Promise<RevisionItem[]> {
  const response = await page.request.get(
    `${E2E_API_ORIGIN}/api/v1/revisions?${query}`,
  );
  expect(response.ok()).toBeTruthy();
  return ((await response.json()) as { items: RevisionItem[] }).items;
}

test("network loss after submission commit is safe to retry without duplicates", async ({
  page,
  context,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `e2e-resilience-${suffix}@matrixbase.test`;
  const summary = `Retry-safe technology summary ${suffix}.`;
  const sourceIds: string[] = [];
  const recordIds: string[] = [];
  const revisionIds: string[] = [];
  let droppedResponse = false;

  try {
    await signUp(context, email, "E2E Resilience Submitter");

    // Let the first request reach the API and commit, then drop the response
    // as a network failure. The retry must replay idempotently.
    await page.route("**/api/v1/submissions", async (route) => {
      if (droppedResponse) {
        await route.continue();
        return;
      }
      droppedResponse = true;
      await route.fetch();
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "UPSTREAM_UNAVAILABLE",
            message: "Simulated response loss after commit",
          },
        }),
      });
    });

    await page.goto("/submit");
    await expect(
      page.getByRole("button", { name: "Article", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Technology", exact: true }).click();
    await page.getByLabel("Name").fill(`E2E Retry Technology ${suffix}`);
    await page.getByLabel("Slug").fill(`e2e-retry-tech-${suffix}`);
    await page.getByLabel("Category").fill("Interconnect");
    await page.getByLabel("Summary").fill(summary);
    await page.getByLabel("Source Publisher").fill("E2E Resilience Source");
    await page
      .getByLabel("Source URL")
      .fill("https://example.org/e2e/resilience-retry");
    await page.getByLabel("Source Locator").fill("Retry fixture");

    await page
      .getByRole("button", { name: "Submit pending revisions" })
      .click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Failed to submit draft" }),
    ).toBeVisible();
    await expect(
      page.getByText("Simulated response loss after commit"),
    ).toBeVisible();

    // Same draft is retried with the same idempotency key/source snapshot.
    await page
      .getByRole("button", { name: "Submit pending revisions" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Draft submitted for review" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Submitted 4 pending field revisions/i),
    ).toBeVisible();
    expect(droppedResponse).toBe(true);

    const revisions = await listRevisions(page, `entity=technology&recordId=`);
    const created = revisions.filter((revision) => revision.value === summary);
    expect(created).toHaveLength(1);
    const recordId = created[0]?.recordId;
    expect(recordId).toBeTruthy();
    const recordRevisions = revisions.filter(
      (revision) => revision.recordId === recordId,
    );
    expect(recordRevisions).toHaveLength(4);
    expect(new Set(recordRevisions.map((revision) => revision.field))).toEqual(
      new Set(["name", "slug", "category", "summary"]),
    );
    if (recordId) recordIds.push(recordId);
    revisionIds.push(...recordRevisions.map((revision) => revision.id));
    const sourceId = recordRevisions[0]?.source.id;
    if (sourceId) sourceIds.push(sourceId);
  } finally {
    try {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      if (recordIds.length === 0) {
        try {
          const created = (
            await listRevisions(page, "entity=technology")
          ).filter((revision) => revision.value === summary);
          for (const revision of created) {
            if (!recordIds.includes(revision.recordId)) {
              recordIds.push(revision.recordId);
            }
            if (!revisionIds.includes(revision.id))
              revisionIds.push(revision.id);
            if (!sourceIds.includes(revision.source.id)) {
              sourceIds.push(revision.source.id);
            }
          }
        } catch {
          // Best-effort fallback cleanup when the test failed before listing.
        }
      }
      cleanupE2e({ email, recordIds, revisionIds, sourceIds });
    } catch (error) {
      console.error("E2E cleanup failed", error);
    }
  }
});

test("concurrent review verification accepts exactly one competing claim", async ({
  page,
  context,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `e2e-concurrent-reviewer-${suffix}@matrixbase.test`;
  const recordId = crypto.randomUUID();
  const source = makeSource("E2E Concurrent Review", "Competing claims");
  const revisionIds: string[] = [];

  try {
    const claimA = await createPendingRevision(
      page.request,
      "technology",
      recordId,
      "summary",
      `Claim A ${suffix}`,
      source,
    );
    const claimB = await createPendingRevision(
      page.request,
      "technology",
      recordId,
      "summary",
      `Claim B ${suffix}`,
      source,
    );
    revisionIds.push(claimA.id, claimB.id);

    await signUp(context, email, "E2E Concurrent Reviewer");
    promoteReviewer(email);

    const review = (id: string) =>
      context.request.post(`${E2E_WEB_ORIGIN}/api/v1/revisions/${id}/review`, {
        headers: {
          origin: E2E_WEB_ORIGIN,
          "content-type": "application/json",
        },
        data: { decision: "verify" },
      });
    const [first, second] = await Promise.all([
      review(claimA.id),
      review(claimB.id),
    ]);
    expect([first.status(), second.status()].sort()).toEqual([200, 409]);
    const conflictResponse = first.status() === 409 ? first : second;
    const conflictBody = (await conflictResponse.json()) as {
      error?: { code?: string };
    };
    expect(conflictBody.error?.code).toBe("STALE_PREDECESSOR");

    const persisted = await listRevisions(
      page,
      `entity=technology&recordId=${recordId}`,
    );
    expect(
      persisted.filter((revision) => revision.review.status === "verified"),
    ).toHaveLength(1);
    expect(
      persisted.filter((revision) => revision.review.status === "pending"),
    ).toHaveLength(1);

    const winner = first.status() === 200 ? claimA : claimB;
    const repeatWinner = await review(winner.id);
    expect(repeatWinner.status()).toBe(409);
    const terminalBody = (await repeatWinner.json()) as {
      error?: { code?: string };
    };
    expect(terminalBody.error?.code).toBe("TERMINAL_STATUS");
    const loser = winner.id === claimA.id ? claimB : claimA;
    const staleLoser = await review(loser.id);
    expect(staleLoser.status()).toBe(409);
    const staleBody = (await staleLoser.json()) as {
      error?: { code?: string };
    };
    expect(staleBody.error?.code).toBe("STALE_PREDECESSOR");
  } finally {
    try {
      cleanupE2e({
        email,
        recordIds: [recordId],
        revisionIds,
        sourceId: source.id,
      });
    } catch (error) {
      console.error("E2E cleanup failed", error);
    }
  }
});

test("anonymous and submitter roles cannot perform reviewer operations", async ({
  page,
  context,
  request,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `e2e-boundary-${suffix}@matrixbase.test`;
  const recordId = crypto.randomUUID();
  const source = makeSource("E2E Boundary", "Permission fixture");
  const revisionIds: string[] = [];

  try {
    const revision = await createPendingRevision(
      page.request,
      "technology",
      recordId,
      "summary",
      `Permission boundary fixture ${suffix}`,
      source,
    );
    revisionIds.push(revision.id);

    // Anonymous API access fails closed.
    const anonymousSubmit = await request.post(
      `${E2E_API_ORIGIN}/api/v1/revisions`,
      {
        headers: { "content-type": "application/json" },
        data: {},
      },
    );
    expect(anonymousSubmit.status()).toBe(401);
    const anonymousReview = await request.post(
      `${E2E_API_ORIGIN}/api/v1/revisions/${revision.id}/review`,
      {
        headers: { "content-type": "application/json" },
        data: { decision: "verify" },
      },
    );
    expect(anonymousReview.status()).toBe(401);

    // Default self-registered account is a submitter, not a reviewer.
    await signUp(context, email, "E2E Submitter Boundary");
    const submitterReview = await context.request.post(
      `${E2E_WEB_ORIGIN}/api/v1/revisions/${revision.id}/review`,
      {
        headers: {
          origin: E2E_WEB_ORIGIN,
          "content-type": "application/json",
        },
        data: { decision: "verify" },
      },
    );
    expect(submitterReview.status()).toBe(403);
    const submitterPublish = await context.request.post(
      `${E2E_WEB_ORIGIN}/api/v1/publish`,
      {
        headers: {
          origin: E2E_WEB_ORIGIN,
          "content-type": "application/json",
        },
        data: { entity: "technology", recordId },
      },
    );
    expect(submitterPublish.status()).toBe(403);
    const submitterAudit = await context.request.get(
      `${E2E_WEB_ORIGIN}/api/v1/audit`,
      { headers: { origin: E2E_WEB_ORIGIN } },
    );
    expect(submitterAudit.status()).toBe(403);

    await page.goto("/audit");
    await expect(
      page.getByRole("heading", { name: "Reviewer access required" }),
    ).toBeVisible();

    await page.goto(`/review?status=pending&q=${recordId}`);
    await expect(
      page.getByText("Pending review (reviewer role required)").first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Verify" })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Publish record" }),
    ).toHaveCount(0);
  } finally {
    try {
      cleanupE2e({
        email,
        recordIds: [recordId],
        revisionIds,
        sourceId: source.id,
      });
    } catch (error) {
      console.error("E2E cleanup failed", error);
    }
  }
});

test("search and assistant surface dependency outages honestly", async ({
  page,
}) => {
  await page.route("**/api/v1/search?**", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          code: "SEARCH_UNAVAILABLE",
          message: "Search service is unreachable",
        },
      }),
    });
  });
  await page.goto("/search");
  await page
    .getByRole("searchbox", { name: "Search published catalog" })
    .fill("rtx");
  await expect(
    page.getByRole("heading", { name: "Search is currently unavailable" }),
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
    .getByRole("textbox", { name: "Ask the MatrixBase assistant" })
    .fill("What memory does the NVIDIA B200 SXM use?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Assistant is currently unavailable" }),
  ).toBeVisible();
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("mobile viewport keeps key catalog and review pages usable without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const expectNoOverflow = async () => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  };

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Understand computing/i }),
  ).toBeVisible();
  await expect(page.locator("#main-content")).toBeVisible();
  await expectNoOverflow();

  await page.goto("/hardware");
  await expect(
    page.getByRole("heading", { name: "Hardware", exact: true }),
  ).toBeVisible();
  await expectNoOverflow();

  await page.goto("/compare");
  await expect(
    page.getByRole("heading", { name: "Compare Catalog Records" }),
  ).toBeVisible();
  await page
    .getByRole("region", { name: "Hardware comparison" })
    .getByRole("checkbox")
    .first()
    .check();
  await expect(
    page.getByRole("button", { name: "Download CSV" }),
  ).toBeVisible();
  await expectNoOverflow();

  await page.goto("/review");
  await expect(
    page.getByRole("heading", { name: "Review Workbench" }),
  ).toBeVisible();
  await expectNoOverflow();
});
