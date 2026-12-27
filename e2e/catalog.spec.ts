import { expect, test } from "@playwright/test";

test.describe("catalog browsing and presentation", () => {
  test("browses home hubs, hardware, models, and NVIDIA data center GPUs", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Models" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Compute" }).first(),
    ).toBeVisible();

    await page
      .getByRole("link", { name: "Compute", exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/hardware$/);
    await expect(page.locator("#main-content")).toBeVisible();

    await page.goto("/hardware/nvidia/data-center-gpu");
    await expect(
      page.getByRole("link", { name: /^B200(\s+SXM)?$/ }),
    ).toBeVisible();

    await page.goto("/models");
    await expect(
      page.getByRole("heading", { name: "AI Models" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /OpenAI/i })).toBeVisible();

    await page.goto("/models/meta");
    await expect(
      page.getByText("Llama 3.1", { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText("Llama 3.1 8B Instruct").first()).toBeVisible();

    await page.goto("/hardware/asus");
    await expect(
      page.getByRole("button", { name: /Intel \(LGA 1851\)/ }),
    ).toBeVisible();
    const boardLink = page.getByRole("link", {
      name: /ROG MAXIMUS Z890 EXTREME/,
    });
    await expect(boardLink).toBeVisible();
    await boardLink.click();
    await expect(page).toHaveURL(/\/hardware\/asus\/rog-maximus-z890-extreme$/);
    await expect(
      page.getByRole("heading", { name: "ROG MAXIMUS Z890 EXTREME" }),
    ).toBeVisible();
    await expect(page.getByText("Z890", { exact: true }).first()).toBeVisible();

    await page.goto("/hardware/motherboards/rog-maximus-z890-extreme");
    await expect(
      page.getByRole("heading", { name: "ROG MAXIMUS Z890 EXTREME" }),
    ).toBeVisible();
  });

  test("assistant page renders heading and composer", async ({ page }) => {
    await page.goto("/assistant");
    await expect(
      page.getByRole("heading", { name: "Ask Matrix" }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Ask the Matrix assistant" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Ask", exact: true }),
    ).toBeVisible();
  });

  test("theme and locale toggles update the shell", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const beforeDark = await html.evaluate((el) =>
      el.classList.contains("dark"),
    );
    await page.getByRole("button", { name: "Toggle color theme" }).click();
    await expect
      .poll(() => html.evaluate((el) => el.classList.contains("dark")))
      .toBe(!beforeDark);

    await page.getByRole("button", { name: "Switch language" }).click();
    await page.goto("/assistant");
    await expect(
      page.getByRole("heading", { name: "问问 Matrix" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: /切换语言|Switch language/ })
      .click();
  });

  test("mobile viewport keeps live pages usable without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const expectNoOverflow = async (path: string) => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
    };

    for (const path of ["/", "/hardware", "/models", "/assistant"]) {
      await page.goto(path);
      await expect(page.locator("#main-content")).toBeVisible();
      await expectNoOverflow(path);
    }
  });
});
