import { test, expect, openState } from "./fixtures.mjs";

test("keyboard focus stays on a map area and Enter opens it", async ({ page, errors }) => {
  await openState(page, "telangana");
  const areas = page.locator('#map path.leaflet-interactive[role="button"]');
  await expect(areas.first()).toBeAttached();

  const first = areas.first();
  const label = await first.getAttribute("aria-label");
  await first.focus();
  await expect(first).toBeFocused();
  await expect(first).toHaveAttribute("stroke", "#334155");
  await expect(page.locator(".region-tip")).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(areas.nth(1)).toBeFocused();
  await expect(first).not.toHaveAttribute("stroke", "#334155");
  await page.keyboard.press("Shift+Tab");
  await expect(first).toBeFocused();

  const crumbs = page.locator("#breadcrumb");
  const before = await crumbs.innerText();
  await page.keyboard.press("Enter");
  await expect(crumbs).not.toHaveText(before, { useInnerText: true });
  if (label) {
    await expect(crumbs).toContainText(label.split(",")[0]);
  }

  // The district's mandal areas keep focus too, and Space opens one.
  await expect(areas.first()).toBeAttached();
  await areas.first().focus();
  await expect(areas.first()).toBeFocused();
  const district = await crumbs.innerText();
  await page.keyboard.press("Space");
  await expect(crumbs).not.toHaveText(district, { useInnerText: true });
  expect(errors).toEqual([]);
});

test("Tab can leave the map after its last area", async ({ page, errors }) => {
  await openState(page, "telangana");
  const areas = page.locator('#map path.leaflet-interactive[role="button"]');
  await expect(areas.first()).toBeAttached();
  const last = areas.last();
  await last.focus();
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  const inMap = await page.evaluate(() => {
    const active = document.activeElement;
    return !active || active === document.body || Boolean(active.matches('path[role="button"]'));
  });
  expect(inMap).toBe(false);
  expect(errors).toEqual([]);
});
