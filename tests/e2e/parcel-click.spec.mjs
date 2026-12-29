import { test, expect, openState } from "./fixtures.mjs";

// The parcel PMTiles are not in a checkout. Feed a deterministic rendered hit
// into the real Leaflet click path without downloading the external tile data.
async function stubParcelLayer(page) {
  await page.route("**/telangana/web/app.js", async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    await route.fulfill({
      response,
      body:
        `
      L.Map.mergeOptions({zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false});
      L.Map.addInitHook(function () { window.testMap = this; });
      L.maplibreGL = function () {
        var layer = L.layerGroup();
        layer.getMaplibreMap = function () { return {
          getLayer: function (id) { return id === 'cad-fill' ? {} : null; },
          isStyleLoaded: function () { return true; },
          project: function (point) { return point; },
          queryRenderedFeatures: function (point, options) {
            return options && options.layers[0] === 'cad-fill' && window.testParcelHit
              ? [{ properties: { Parcel_num: 'TEST-123' } }] : [];
          }
        }; };
        return layer;
      };
    ` + source
    });
  });
}

test("parcel click keeps the open village in GeoJSON boundary mode", async ({ page }) => {
  await stubParcelLayer(page);
  await page.goto("/telangana/web/index.html#v=577488");
  await expect(page.locator("#map-loading")).toBeHidden({ timeout: 20_000 });
  await expect(page.locator("#panel")).toContainText("LGD 577488", { timeout: 20_000 });
  const crumbs = page.locator("#breadcrumb");
  const before = await crumbs.textContent();
  const path = page.locator("#map path.leaflet-interactive[aria-label^='Dameracherla']");
  // Zoom in on the selected mandal's geometry, then dispatch a DOM click on
  // its SVG path (Leaflet's layer and map handlers both receive it).
  await page.evaluate(() => {
    const map = window.testMap;
    const region = Object.values(map._layers).find((layer) =>
      layer.getElement?.()?.getAttribute("aria-label")?.startsWith("Dameracherla")
    );
    map.stop();
    map.setView(region.getCenter(), 13, { animate: false, reset: true });
    window.testParcelHit = true;
  });
  await expect(path).toBeVisible();
  await page.locator(".cad-toggle").click();
  await expect(page.locator(".cad-toggle")).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => window.testMap.getZoom())).toBe(13);
  await path.dispatchEvent("click", { bubbles: true, clientX: 760, clientY: 420 });
  await expect(page.locator(".cad-pop")).toContainText("TEST-123");
  await expect(crumbs).toHaveText(before);
  await expect(page.locator("#panel")).toContainText("LGD 577488");
  await expect(page).toHaveURL(/#v=577488$/);
  expect(await page.evaluate(() => window.testMap.getZoom())).toBe(13);
});

test("parcel click wins over district drill-down but a non-parcel click can drill down", async ({
  page
}) => {
  await stubParcelLayer(page);
  await openState(page, "telangana");
  const crumbs = page.locator("#breadcrumb");
  const before = await crumbs.textContent();
  const path = page.locator("#map path.leaflet-interactive[aria-label^='Nalgonda']");
  await page.evaluate(() => {
    const map = window.testMap;
    const region = Object.values(map._layers).find((layer) =>
      layer.getElement?.()?.getAttribute("aria-label")?.startsWith("Nalgonda")
    );
    map.stop();
    map.setView(region.getCenter(), 13, { animate: false, reset: true });
    window.testParcelHit = true;
  });
  await expect(path).toBeVisible();
  await page.locator(".cad-toggle").click();
  await expect(page.locator(".cad-toggle")).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => window.testMap.getZoom())).toBe(13);
  await path.dispatchEvent("click", { bubbles: true, clientX: 760, clientY: 420 });
  await expect(page.locator(".cad-pop")).toContainText("TEST-123");
  await expect(crumbs).toHaveText(before);
  await page.evaluate(() => {
    window.testParcelHit = false;
  });
  await path.dispatchEvent("click", { bubbles: true, clientX: 760, clientY: 420 });
  await expect(crumbs).toContainText("Nalgonda");
});
