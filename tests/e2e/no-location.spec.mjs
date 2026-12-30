// Mumbai Suburban's talukas have no map shape and its villages no point
// (#244, #245); Mumbai city is a district with no villages at all.
import { test, expect, openState } from "./fixtures.mjs";

const ANDHERI = 943421;

/** Click "Near me" while standing at a point. */
async function nearMeAt(page, latitude, longitude) {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude, longitude });
  await openState(page, "maharashtra");
  await page.locator("#near-me").click();
}

test("a village with no known location still opens", async ({ page, errors }) => {
  await openState(page, "maharashtra", `#v=${ANDHERI}`);
  const panel = page.locator("#panel");
  await expect(panel.locator(".vd-head .title")).toHaveText("Andheri");
  await expect(panel.locator(".vpop-note")).toContainText("isn’t on the map yet");
  // Mandi, schemes and share need no location; weather, soil, nearby and
  // directions do.
  await expect(panel.locator(".vd-tile")).toHaveText([/mandi/i, /scheme/i, /share/i]);
  await expect(page.locator(".village-pin")).toHaveCount(0);
  expect(page.url()).toContain(`#v=${ANDHERI}`);
  expect(errors).toEqual([]);
});

for (const [place, lat, lng] of [
  ["Andheri", 19.1197, 72.8464],
  ["Borivali", 19.2307, 72.8567],
  ["Kurla", 19.0726, 72.8845]
]) {
  test(`Near me in ${place} opens Mumbai Suburban, not another district`, async ({
    page,
    errors
  }) => {
    await nearMeAt(page, lat, lng);
    await expect(page.locator("#breadcrumb")).toContainText("Mumbai Suburban");
    await expect(page.locator("#panel .vd-head")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

for (const [place, lat, lng] of [
  ["Fort", 18.9338, 72.8356],
  ["Dadar", 19.0178, 72.8478]
]) {
  test(`Near me in ${place} says Mumbai city has no villages`, async ({ page, errors }) => {
    await nearMeAt(page, lat, lng);
    await expect(page.getByText("Mumbai has no villages")).toBeVisible();
    await expect(page.locator("#panel .vd-head")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
