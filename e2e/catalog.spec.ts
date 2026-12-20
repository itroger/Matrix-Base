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
  });
});
