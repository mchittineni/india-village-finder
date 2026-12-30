// Shared Playwright fixture: fixed replies for every outside host, and a list
// of console errors / page errors collected while the test runs.
import { test as base, expect } from "@playwright/test";

// The page's own <script>/<link> CDN files (SRI-pinned) are the only real
// network the tests use.
const CDN = new Set(["unpkg.com", "cdn.jsdelivr.net"]);

// 1×1 transparent PNG for map tiles and WMS overlays.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

/**
 * Fixed reply for an outside request, keyed on host and path.
 * @param {URL} url
 * @param {string} type  Playwright resource type.
 */
function stub(url, type) {
  const json = (body) => ({
    status: 200,
    contentType: "application/json",
    headers: { "Access-Control-Allow-Origin": "*" },
    body: JSON.stringify(body)
  });
  if (type === "image" || /\.(png|jpe?g|webp)$/.test(url.pathname) || /wms/i.test(url.href)) {
    return { status: 200, contentType: "image/png", body: PNG };
  }
  if (/overpass/.test(url.host)) return json({ elements: [] });
  if (/open-meteo/.test(url.host)) return json({});
  if (url.host === "raw.githubusercontent.com" && /mandi-prices/.test(url.pathname)) {
    return json({ state: "Test", updated: "2026-12-01T00:00:00Z", columns: [], rows: [] });
  }
  if (url.host === "raw.githubusercontent.com" && /farmer-schemes/.test(url.pathname)) {
    return json({ updated: "2026-12-01T00:00:00Z", schemes: [] });
  }
  // Anything else (PMTiles, other data branches, APIs): a plain 404, which the
  // app already treats as "not available".
  return { status: 404, headers: { "Access-Control-Allow-Origin": "*" }, body: "" };
}

export const test = base.extend({
  /** Console errors and uncaught page errors seen during the test. */
  errors: async ({ page }, use) => {
    const errors = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(String(e)));
    await use(errors);
  },
  page: async ({ page }, use) => {
    await page.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
        // Published to data/* branches and overlaid at deploy time, so they are
        // not in a checkout. An empty index is what the app gets with no parcels.
        if (/\/web\/data\/(parcels_index|village_points)\.json$/.test(url.pathname)) {
          return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
        }
        return route.continue();
      }
      if (CDN.has(url.hostname)) return route.continue();
      if (url.protocol === "data:") return route.continue();
      return route.fulfill(stub(url, req.resourceType()));
    });
    await use(page);
  }
});

export { expect };

export const STATES = [
  "andhra_pradesh",
  "telangana",
  "karnataka",
  "tamil_nadu",
  "kerala",
  "maharashtra"
];

/**
 * Open a state app and wait until the first map paint is done.
 * @param {import("@playwright/test").Page} page
 * @param {string} slug
 * @param {string} [hash]
 */
export async function openState(page, slug, hash = "") {
  await page.goto(`/${slug}/web/index.html${hash}`);
  await expect(page.locator("#map-loading")).toBeHidden({ timeout: 20_000 });
  await expect(page.locator("#map path.leaflet-interactive").first()).toBeVisible();
}
