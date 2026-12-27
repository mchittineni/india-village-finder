import { test, expect, openState } from "./fixtures.mjs";

async function holdWeather(page) {
  await page.route(/open-meteo/, () => {
    // never answered
  });
}

test("a weather lookup that never answers ends in the retry button", async ({ page }) => {
  await holdWeather(page);
  await openState(page, "telangana", "#v=568959");
  await expect(page.locator("#panel")).toContainText("LGD 568959");
  await page.clock.install();
  await page.locator("#panel .vd-tile", { hasText: "Weather & forecast" }).click();
  const status = page.locator("#panel .vd-out-body .nb-status");
  await expect(status).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect(page.locator("#panel .vd-out-body .nb-retry")).toBeVisible();
});

test("a soil lookup that never answers waits up to 20 seconds", async ({ page }) => {
  await page.route(/soilgrids|isric/, () => {});
  await openState(page, "telangana", "#v=568959");
  await expect(page.locator("#panel")).toContainText("LGD 568959");
  await page.clock.install();
  await page.locator("#panel .vd-tile", { hasText: "Soil & fertilizer" }).click();
  await expect(page.locator("#panel .vd-out-body .nb-status")).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect(page.locator("#panel .vd-out-body .nb-retry")).toHaveCount(0);
  await page.clock.fastForward(10_000);
  await expect(page.locator("#panel .vd-out-body .nb-retry")).toBeVisible();
});
