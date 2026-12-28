import { test, expect, openState } from "./fixtures.mjs";

/** Hold every matching request open (never answered) and count them. */
async function hold(page, pattern) {
  const held = { count: 0 };
  await page.route(pattern, () => {
    held.count++;
    // never answered
  });
  return held;
}

async function openVillage(page) {
  await openState(page, "telangana", "#v=568959");
  await expect(page.locator("#panel")).toContainText("LGD 568959");
  await page.clock.install();
}

test("a weather lookup that never answers ends in the retry button", async ({ page }) => {
  await hold(page, /open-meteo/);
  await openVillage(page);
  await page.locator("#panel .vd-tile", { hasText: "Weather & forecast" }).click();
  const status = page.locator("#panel .vd-out-body .nb-status");
  await expect(status).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect(page.locator("#panel .vd-out-body .nb-retry")).toBeVisible();
});

test("a soil lookup that never answers waits up to 20 seconds", async ({ page }) => {
  await hold(page, /soilgrids|isric/);
  await openVillage(page);
  await page.locator("#panel .vd-tile", { hasText: "Soil & fertilizer" }).click();
  await expect(page.locator("#panel .vd-out-body .nb-status")).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect(page.locator("#panel .vd-out-body .nb-retry")).toHaveCount(0);
  await page.clock.fastForward(10_000);
  await expect(page.locator("#panel .vd-out-body .nb-retry")).toBeVisible();
});

test("Retry after a weather lookup times out sends a new request", async ({ page }) => {
  const held = await hold(page, /open-meteo/);
  await openVillage(page);
  await page.locator("#panel .vd-tile", { hasText: "Weather & forecast" }).click();
  await expect(page.locator("#panel .vd-out-body .nb-status")).toBeVisible();
  await expect.poll(() => held.count).toBe(1);
  await page.clock.fastForward(11_000);
  const retry = page.locator("#panel .vd-out-body .nb-retry");
  await expect(retry).toBeVisible();
  await retry.click();
  await expect.poll(() => held.count).toBe(2);
});

test("Retry after a soil lookup times out sends new requests", async ({ page }) => {
  const held = await hold(page, /soilgrids|isric/);
  await openVillage(page);
  await page.locator("#panel .vd-tile", { hasText: "Soil & fertilizer" }).click();
  await expect(page.locator("#panel .vd-out-body .nb-status")).toBeVisible();
  await expect.poll(() => held.count).toBe(2);
  await page.clock.fastForward(21_000);
  const retry = page.locator("#panel .vd-out-body .nb-retry");
  await expect(retry).toBeVisible();
  await retry.click();
  await expect.poll(() => held.count).toBe(4);
});
