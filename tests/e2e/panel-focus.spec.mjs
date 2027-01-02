// Keyboard focus in the three corner panels: Mandi prices, Schemes, Land parcels (#261).
import { test, expect, openState } from "./fixtures.mjs";

const VILLAGE = "#v=568959";

/** Open a village with one fixed land parcel, as the parcel tiles are not in a checkout. */
async function openVillage(page) {
  await page.route("**/telangana/web/app.js", async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    await route.fulfill({
      response,
      body:
        `
      L.maplibreGL = function () {
        var layer = L.layerGroup();
        layer.getMaplibreMap = function () { return {
          getLayer: function () { return {}; },
          setFilter: function () {},
          setPaintProperty: function () {},
          isStyleLoaded: function () { return true; },
          queryRenderedFeatures: function () {
            return window.testNoParcels ? [] : [{
              properties: { Parcel_num: 'TEST-123' },
              geometry: { type: 'Point', coordinates: [78.5, 19.7] }
            }];
          }
        }; };
        return layer;
      };
    ` + source
    });
  });
  await openState(page, "telangana", VILLAGE);
  await expect(page.locator("#panel")).toContainText("LGD 568959");
}

const PANELS = [
  ["Mandi prices", /mandi/i, "#mandi-panel"],
  ["Schemes", /schemes/i, "#schemes-panel"],
  ["Land parcels", /land parcels/i, "#parcel-list"]
];

for (const [name, label, id] of PANELS) {
  test(`${name}: focus moves in, and Escape or Close gives it back`, async ({ page, errors }) => {
    await openVillage(page);
    const tile = page.locator("#panel").getByRole("button", { name: label });
    const panel = page.locator(id);

    await tile.press("Enter");
    await expect(panel.locator(".pl-title")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("button", { name: "Close" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(tile).toBeFocused();

    await tile.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(panel).toBeHidden();
    await expect(tile).toBeFocused();
    expect(errors).toEqual([]);
  });
}

test("Escape in the search box clears the search before it closes a panel", async ({ page }) => {
  await openVillage(page);
  await page.locator("#panel").getByRole("button", { name: /mandi/i }).press("Enter");
  const panel = page.locator("#mandi-panel");
  const search = page.locator("#search");
  await search.fill("Kothapalli");
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(panel).toBeVisible();
  await search.press("Escape");
  await expect(panel).toBeHidden();
  await expect(search).toBeFocused();
});

test("focus returns to the tile after a language change has drawn it again", async ({ page }) => {
  await openVillage(page);
  await page.locator("#panel").getByRole("button", { name: /mandi/i }).press("Enter");
  await page.locator("#lang-select").selectOption("hi");
  await page.locator("#mp-search").press("Escape");
  await expect(page.locator("#mandi-panel")).toBeHidden();
  await expect(page.locator('[data-tile="mandi"]')).toBeFocused();
});

test("a parcel list that loads late does not take focus from the search box", async ({ page }) => {
  await openVillage(page);
  await page.evaluate(() => {
    window.testNoParcels = true;
  });
  await page
    .locator("#panel")
    .getByRole("button", { name: /land parcels/i })
    .press("Enter");
  const search = page.locator("#search");
  await search.focus();
  await page.evaluate(() => {
    window.testNoParcels = false;
  });
  await expect(page.locator("#parcel-list")).toBeVisible();
  await expect(search).toBeFocused();
});

test("on a phone, closing Land parcels gives focus to the panel toggle", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openVillage(page);
  await page
    .locator("#panel")
    .getByRole("button", { name: /land parcels/i })
    .press("Enter");
  await expect(page.locator("#parcel-list .pl-title")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#parcel-list")).toBeHidden();
  await expect(page.locator("#collapse-btn")).toBeFocused();
});

test("parcels that load late do not replace a panel opened since", async ({ page }) => {
  await openVillage(page);
  await page.evaluate(() => {
    window.testNoParcels = true;
  });
  const tiles = page.locator("#panel");
  await tiles.getByRole("button", { name: /land parcels/i }).press("Enter");
  await tiles.getByRole("button", { name: /mandi/i }).press("Enter");
  const search = page.locator("#mp-search");
  await search.focus();
  await page.evaluate(() => {
    window.testNoParcels = false;
  });
  // The list asks for its parcels again every 450 ms.
  await page.waitForTimeout(1000);
  await expect(page.locator("#parcel-list")).toBeHidden();
  await expect(search).toBeFocused();
});
