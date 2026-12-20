import { expect, test } from "@playwright/test";

test.describe("catalog browsing and presentation", () => {
  test("browses published hardware, models, benchmarks, and search results", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Understand computing/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Published catalog overview" }),
    ).toBeVisible();
    await expect(page.locator("#main-content")).toBeVisible();

    await page
      .getByRole("link", { name: "Hardware", exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/hardware$/);
    await expect(
      page.getByRole("heading", { name: "NVIDIA GeForce RTX 4090" }),
    ).toBeVisible();

    await page.goto("/models");
    await expect(page.getByText("Llama 3.1 8B Instruct")).toBeVisible();

    await page.goto("/benchmarks");
    await expect(
      page.getByRole("heading", {
        name: "MLPerf Inference v5.0 Datacenter Llama 2 70B Offline",
      }),
    ).toBeVisible();

    await page.goto("/search?q=mlperf");
    await expect(
      page.getByRole("link", {
        name: /MLPerf Inference v5.0 Datacenter Llama 2 70B Offline/i,
      }),
    ).toBeVisible();
  });

  test("assistant and submission pages render honest states", async ({
    page,
  }) => {
    await page.goto("/assistant");
    await expect(
      page.getByRole("heading", { name: "AI Assistant" }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: /ask the matrixbase assistant/i }),
    ).toBeVisible();

    await page.goto("/submit");
    await expect(
      page.getByRole("heading", { name: "Submit Content Draft" }),
    ).toBeVisible();
    await expect(page.getByText("Sign in to submit drafts")).toBeVisible();
  });

  test("compares published hardware and models side by side with shareable URL", async ({
    page,
  }) => {
    await page.goto("/hardware");
    await page.getByRole("link", { name: "Compare hardware →" }).click();
    await expect(page).toHaveURL(/\/compare$/);
    await expect(
      page.getByRole("heading", { name: "Compare Catalog Records" }),
    ).toBeVisible();

    const gpuSection = page.getByRole("region", {
      name: "Hardware comparison",
    });
    await expect(
      gpuSection.getByRole("heading", { name: "No records selected yet" }),
    ).toBeVisible();
    await gpuSection.getByRole("checkbox").nth(0).check();
    await gpuSection.getByRole("checkbox").nth(1).check();
    await expect(page).toHaveURL(/gpus=/);
    await expect(
      gpuSection.getByRole("button", { name: "Download CSV" }),
    ).toBeVisible();
    await expect(
      gpuSection.locator('tr[data-differs="true"]').first(),
    ).toBeVisible();
    await expect(gpuSection.getByText("Differs").first()).toBeVisible();

    await page.reload();
    await expect(
      gpuSection.getByRole("button", { name: "Download CSV" }),
    ).toBeVisible();
    await gpuSection.getByRole("button", { name: "Clear selection" }).click();
    await expect(
      gpuSection.getByRole("heading", { name: "No records selected yet" }),
    ).toBeVisible();

    const modelSection = page.getByRole("region", {
      name: "AI model comparison",
    });
    await modelSection.getByRole("checkbox").nth(0).check();
    await modelSection.getByRole("checkbox").nth(1).check();
    await expect(modelSection.getByText("Largest parameters")).toBeVisible();
    await expect(
      modelSection.getByRole("button", { name: "Download CSV" }),
    ).toBeVisible();
  });

  test("theme and locale toggles update the shell", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const beforeDark = await html.evaluate((element) =>
      element.classList.contains("dark"),
    );
    await page.getByRole("button", { name: "Toggle color theme" }).click();
    await expect
      .poll(async () =>
        html.evaluate((element) => element.classList.contains("dark")),
      )
      .not.toBe(beforeDark);

    await page.getByRole("button", { name: "Switch language" }).click();
    await expect(
      page.getByRole("heading", { name: /用数据理解/ }),
    ).toBeVisible();
    await page.goto("/hardware");
    await expect(page.getByRole("heading", { name: "硬件" })).toBeVisible();
    await page.goto("/models");
    await expect(page.getByRole("heading", { name: "AI 模型" })).toBeVisible();
    await page.goto("/review");
    await expect(
      page.getByRole("heading", { name: "审核工作台" }),
    ).toBeVisible();
    await page.goto("/compare");
    await expect(
      page.getByRole("heading", { name: "目录记录对比" }),
    ).toBeVisible();
  });
});
