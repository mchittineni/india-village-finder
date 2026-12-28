import { test, expect, openState } from "./fixtures.mjs";

test("going back while the mandal shapes load does not draw the old district", async ({
  page,
  errors
}) => {
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/web/data/mandals.geojson", async (route) => {
    await ready;
    await route.continue();
  });
  await openState(page, "telangana");
  const district = page.locator("#panel .row.clickable").filter({ hasText: "Adilabad" }).first();
  await expect(district).toBeVisible();
  await district.click();
  await expect(page.locator("#panel .panel-loading")).toBeVisible();
  await page.locator("#breadcrumb .crumb").first().click();
  await expect(page.locator("#breadcrumb")).toContainText("All districts");
  const before = await page.locator("#map path.leaflet-interactive").count();
  release();
  await page.waitForTimeout(2500);
  await expect(page.locator("#breadcrumb")).toContainText("All districts");
  expect(await page.locator("#map path.leaflet-interactive").count()).toBe(before);
  expect(errors).toEqual([]);
});
