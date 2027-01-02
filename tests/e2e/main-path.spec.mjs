// Main path through a state app, in a real browser. Every outside host gets
// fixed replies (fixtures.mjs).
import AxeBuilder from "@axe-core/playwright";
import { test, expect, openState, STATES } from "./fixtures.mjs";

test.describe("state pages", () => {
  for (const slug of STATES) {
    test(`${slug} opens with no console error`, async ({ page, errors }) => {
      await openState(page, slug);
      await expect(page.locator("#breadcrumb")).not.toBeEmpty();
      await expect(page.locator("#freshness")).not.toBeEmpty();
      expect(errors).toEqual([]);
    });
  }
});

test("search, open a village, and share its #v= link", async ({ page, errors }) => {
  await openState(page, "telangana");
  await page.locator("#search").fill("Bheempur");
  await page.locator("#panel button.row", { hasText: "PIN 504312" }).first().click();

  await expect(page).toHaveURL(/#v=568959$/);
  const crumbs = page.locator("#breadcrumb");
  await expect(crumbs).toContainText("Adilabad");
  await expect(crumbs).toContainText("Bheempur");
  await expect(page.locator("#panel")).toContainText("LGD 568959");

  // A shared link opens straight onto the same village.
  const link = page.url();
  const fresh = await page.context().newPage();
  await fresh.goto(link);
  await expect(fresh.locator("#panel")).toContainText("LGD 568959", { timeout: 20_000 });
  await fresh.close();

  expect(errors).toEqual([]);
});

test("keyboard search shortcut focuses search, ignores fields, and Escape clears results", async ({
  page
}) => {
  await openState(page, "telangana");
  const search = page.locator("#search");
  const hint = page.locator(".search-shortcut");

  await expect(hint).toBeVisible();
  await expect(search).toHaveAttribute("aria-keyshortcuts", "/");
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(hint).toBeHidden();

  await page.evaluate(() => {
    const input = document.createElement("input");
    input.id = "shortcut-ignore-input";
    document.body.append(input);
    input.focus();
  });
  const otherInput = page.locator("#shortcut-ignore-input");
  await page.keyboard.press("/");
  await expect(otherInput).toBeFocused();
  await expect(otherInput).toHaveValue("/");
  await otherInput.evaluate((input) => input.remove());

  for (const shortcut of ["Control+/", "Alt+/", "Meta+/"]) {
    await page.keyboard.press(shortcut);
    await expect(search).not.toBeFocused();
  }

  await search.fill("Bheempur");
  await expect(page.locator("#panel button.row", { hasText: "PIN 504312" }).first()).toBeVisible();
  await expect(hint).toBeHidden();
  await search.dispatchEvent("keydown", { key: "Escape", isComposing: true });
  await expect(search).toHaveValue("Bheempur");
  await expect(page.locator("#panel button.row", { hasText: "PIN 504312" }).first()).toBeVisible();

  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(page.locator("#clear-search")).toBeHidden();
  await expect(page.locator("#panel button.row", { hasText: "PIN 504312" })).toHaveCount(0);
});

test("clearing the search brings back the open village and keeps the cursor in the box", async ({
  page,
  errors
}) => {
  await openState(page, "telangana", "#v=909878");
  const panel = page.locator("#panel");
  const head = panel.locator(".vd-head");
  await expect(panel).toContainText("LGD 909878");
  const search = page.locator("#search");

  await search.fill("Adilabad");
  await expect(panel).toContainText(/matches/i);
  await page.locator("#clear-search").click();
  await expect(head).toBeVisible();
  await expect(panel).toContainText("LGD 909878");
  await expect(panel.locator(".vd-tile").first()).toBeVisible();
  await expect(page).toHaveURL(/#v=909878$/);
  await expect(search).toBeFocused();

  // Typing one character, or deleting back to one, also restores the panel.
  await search.pressSequentially("Ad");
  await expect(panel).toContainText(/matches/i);
  await search.press("Backspace");
  await expect(head).toBeVisible();
  await expect(search).toBeFocused();
  // Mark the open heading so the test can wait until the panel is drawn again.
  await head.evaluate((node) => node.setAttribute("data-old", "1"));
  await search.press("Backspace");
  await expect(panel.locator(".vd-head[data-old]")).toHaveCount(0);
  await head.evaluate((node) => node.setAttribute("data-old", "1"));
  await search.pressSequentially("A");
  await expect(panel.locator(".vd-head[data-old]")).toHaveCount(0);
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("A");
  await expect(head).toBeVisible();
  expect(errors).toEqual([]);
});

test("clearing the search with no village open shows the mandal, district or state panel", async ({
  page,
  errors
}) => {
  await openState(page, "telangana", "#v=909878");
  const panel = page.locator("#panel");
  await expect(panel).toContainText("LGD 909878");
  const search = page.locator("#search");
  const crumbs = page.locator("#breadcrumb .crumb");

  for (const [level, crumb] of [
    ["mandal", 2],
    ["district", 1],
    ["state", 0]
  ]) {
    await crumbs.nth(crumb).click();
    await expect(page.locator("#app")).toHaveAttribute("data-level", level);
    await search.fill("Kothapalli");
    await expect(panel).toContainText(/matches/i);
    await page.locator("#clear-search").click();
    await expect(panel).not.toContainText(/matches/i);
    await expect(panel.locator(".row.clickable").first()).toBeVisible();
    await expect(panel.locator(".vd-head")).toHaveCount(0);
    await expect(page.locator("#app")).toHaveAttribute("data-level", level);
  }
  expect(errors).toEqual([]);
});

test("hiding the desktop sidebar moves focus to the visible toggle and back", async ({ page }) => {
  await page.setViewportSize({ width: 821, height: 800 });
  await openState(page, "andhra_pradesh");
  const hide = page.locator("#collapse-btn");
  const show = page.locator("#show-sidebar");

  await hide.press("Enter");
  await expect(show).toBeFocused();
  await expect(page.locator("#sidebar")).toBeHidden();
  await expect(page.locator("#map-wrap")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator("#sidebar :focus")).toHaveCount(0);

  await show.press("Enter");
  await expect(hide).toBeFocused();
  await expect(page.locator("#search")).toBeVisible();
});

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 }
]) {
  test(`search shortcut expands the collapsed panel at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openState(page, "telangana");
    await page.locator("#collapse-btn").click();
    await expect(page.locator("#app")).toHaveClass(/collapsed/);
    if (viewport.width <= 820) {
      await expect(page.locator("#search")).toBeVisible();
      await expect(page.locator("#show-sidebar")).toBeHidden();
    }

    await page.keyboard.press("/");
    await expect(page.locator("#app")).not.toHaveClass(/collapsed/);
    await expect(page.locator("#search")).toBeFocused();
    await page.locator("#search").fill("Bheempur");
    await expect(
      page.locator("#panel button.row", { hasText: "PIN 504312" }).first()
    ).toBeVisible();
  });
}

test("search badge leaves room for English and Urdu placeholders", async ({ page }) => {
  await openState(page, "telangana");
  for (const [language, direction] of [
    ["en", "ltr"],
    ["ur", "rtl"]
  ]) {
    await page.locator("#lang-select").selectOption(language);
    await expect(page.locator("#sidebar")).toHaveAttribute("dir", direction);
    const badge = page.locator(".search-shortcut");
    await expect(badge).toBeVisible();
    const space = await badge.evaluate((el) => {
      const input = document.querySelector("#search");
      const badgeRect = el.getBoundingClientRect();
      const inputRect = input.getBoundingClientRect();
      const style = getComputedStyle(input);
      return style.direction === "rtl"
        ? inputRect.left + parseFloat(style.paddingLeft) - badgeRect.right
        : badgeRect.left - (inputRect.right - parseFloat(style.paddingRight));
    });
    expect(space).toBeGreaterThanOrEqual(0);
  }
});

test("keyboard: Tab into the map, open an area with Enter, Tab out", async ({ page }) => {
  await openState(page, "telangana");
  const before = await page.locator("#breadcrumb").innerText();

  await page.locator("#search").focus();
  // True when focus sits on an area (SVG path) inside the map.
  const inMap = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      return !!a && a.tagName === "path" && !!document.querySelector("#map")?.contains(a);
    });
  // The whole district list comes before the map in the Tab order.
  for (let i = 0; i < 80 && !(await inMap()); i++) await page.keyboard.press("Tab");
  expect(await inMap(), "an area on the map takes focus").toBe(true);

  await page.waitForTimeout(200);
  expect(await inMap(), "the focused area keeps focus").toBe(true);
  await page.keyboard.press("Enter");
  await expect(page.locator("#breadcrumb")).not.toHaveText(before);

  let left = false;
  for (let i = 0; i < 300 && !left; i++) {
    await page.keyboard.press("Tab");
    left = await page.evaluate(
      () => !document.querySelector("#map").contains(document.activeElement)
    );
  }
  expect(left, "Tab can leave the map").toBe(true);
});

test("the district legend has no backwards range and keeps the map colours", async ({ page }) => {
  await openState(page, "telangana");
  await page.locator("#panel .row.clickable").filter({ hasText: "Warangal" }).first().click();
  const rows = page.locator("#legend-scale .legend-row");
  // Two breaks are 18, so the fifth class (19 to 18) is empty and has no row.
  await expect(rows).toHaveText(["1–10", "11–13", "14–15", "16–18", "19+"]);

  const legend = await rows
    .locator(".legend-swatch")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  const map = await page
    .locator("#map path.leaflet-interactive")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fill));
  expect([...new Set(map)].filter((c) => legend.includes(c)).sort()).toEqual([...legend].sort());
});

test("a failed villages.json lets the user retry the current search", async ({ page }) => {
  let attempts = 0;
  await page.route("**/web/data/villages.json", (route) => {
    attempts++;
    if (attempts === 1) return route.abort();
    if (attempts === 2) return route.fulfill({ json: {} });
    return route.continue();
  });
  await openState(page, "telangana");
  const search = page.locator("#search");
  await search.fill("Guntur");
  const retry = page.getByRole("button", { name: /retry/i });
  await expect(retry).toBeVisible();
  expect(attempts).toBe(1);
  await retry.click();
  await expect(retry).toBeVisible();
  expect(attempts).toBe(2);
  await search.fill("Bheempur");
  await retry.click();
  await expect(page.locator("#panel button.row", { hasText: "PIN 504312" }).first()).toBeVisible();
  await expect(search).toHaveValue("Bheempur");
  expect(attempts).toBe(3);
});

test("mandal shapes load independently and the open list can be retried", async ({ page }) => {
  let release;
  const waiting = new Promise((resolve) => {
    release = resolve;
  });
  let offline = true;
  await page.route("**/web/data/villages.json", async (route) => {
    await waiting;
    return offline ? route.abort() : route.continue();
  });
  await openState(page, "telangana");
  const rows = page.locator("#panel .list button.row");
  try {
    await rows.filter({ hasText: "Adilabad" }).first().click();
    await expect(page.locator("#app")).toHaveAttribute("data-level", "district");
    await expect(page.locator("#map path.leaflet-interactive").first()).toBeVisible();
    await rows.first().click();
    await expect(page.locator("#panel .panel-loading")).toBeVisible();
  } finally {
    release();
  }
  const retry = page.getByRole("button", { name: /retry/i });
  await expect(retry).toBeVisible();
  offline = false;
  await retry.click();
  await expect(rows.first()).toBeVisible();
  await expect(page.locator("#app")).toHaveAttribute("data-level", "mandal");
});

test("a failed mandal boundary request does not disable village search", async ({ page }) => {
  await page.route("**/web/data/mandals.geojson", (route) => route.abort());
  await openState(page, "telangana");
  await page.locator("#search").fill("Bheempur");
  await expect(page.locator("#panel button.row", { hasText: "PIN 504312" }).first()).toBeVisible();
});

// Problems axe already finds on main, as "rule target". They are real and
// should be fixed; until then they are listed here so that any NEW problem
// fails the run. Remove a line once its problem is fixed.
const KNOWN_AXE = {
  state: [
    "color-contrast #near-me-label",
    "color-contrast .stat.tg:nth-child(1) > .lab",
    "color-contrast .stat.tg:nth-child(2) > .lab",
    "color-contrast .stat.tg:nth-child(3) > .lab",
    "label-content-name-mismatch #brand-home"
  ],
  village: [
    "aria-command-name .leaflet-marker-icon",
    "color-contrast #near-me-label",
    "color-contrast .crumb:nth-child(1)",
    "color-contrast .crumb:nth-child(3)",
    "color-contrast .crumb:nth-child(5)",
    "label-content-name-mismatch #brand-home"
  ]
};

test.describe("accessibility (axe)", () => {
  /** @returns {Promise<string[]>} "rule target" for each failing node. */
  const scan = async (page) => {
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      // Leaflet's own tile <img>s are not ours to fix.
      .exclude(".leaflet-tile-pane")
      .analyze();
    return violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target.join(" ")}`));
  };

  test("state page", async ({ page }) => {
    await openState(page, "telangana");
    const found = await scan(page);
    expect(found.filter((f) => !KNOWN_AXE.state.includes(f))).toEqual([]);
  });

  test("village page", async ({ page }) => {
    await openState(page, "telangana", "#v=568959");
    await expect(page.locator("#panel")).toContainText("LGD 568959");
    const found = await scan(page);
    expect(found.filter((f) => !KNOWN_AXE.village.includes(f))).toEqual([]);
  });
});

test("opening another village closes the mandi panel, while changing language keeps it open", async ({
  page,
  errors
}) => {
  await openState(page, "telangana", "#v=568959");
  await expect(page.locator("#panel")).toContainText("LGD 568959");

  await page.locator("#panel").getByRole("button", { name: /mandi/i }).click();
  await expect(page.locator("#mandi-panel")).toBeVisible();

  await page.locator("#lang-select").selectOption("hi");
  await expect(page.locator("#mandi-panel")).toBeVisible();

  await page.locator("#search").fill("Kothapalli");
  const otherVillage = page.locator("#panel .row.clickable").first();
  await expect(otherVillage).toBeVisible();
  await otherVillage.click();

  await expect(page.locator("#mandi-panel")).toBeHidden();
  expect(errors).toEqual([]);
});

test("clearing search while villages.json loads leaves the normal panel in place", async ({
  page,
  errors
}) => {
  let releaseVillages;
  const villagesReady = new Promise((resolve) => {
    releaseVillages = resolve;
  });
  await page.route("**/web/data/villages.json", async (route) => {
    await villagesReady;
    await route.continue();
  });

  await openState(page, "telangana");
  const search = page.locator("#search");
  await search.fill("Guntur");
  await expect(page.locator("#panel .panel-loading")).toBeVisible();
  await search.fill("");
  releaseVillages();

  await expect(page.locator("#panel")).not.toContainText(/matches/i);
  await expect(page.locator("#panel .row.clickable").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("changing language after opening a district or mandal from search keeps that view", async ({
  page,
  errors
}) => {
  await openState(page, "telangana");
  const search = page.locator("#search");
  await search.fill("Adilabad");
  const districtResult = page
    .locator("#panel .row.clickable")
    .filter({ hasText: "Adilabad" })
    .filter({ hasText: "District" })
    .first();
  await expect(districtResult).toBeVisible();
  await districtResult.click();

  await expect(search).toHaveValue("");
  await expect(page.locator("#breadcrumb")).toContainText("Adilabad");

  await page.locator("#lang-select").selectOption("hi");
  await expect(page.locator("#panel")).not.toContainText(/matches/i);
  await expect(page.locator("#panel .detail-head")).toBeVisible();
  await expect(page.locator("#breadcrumb .crumb")).toHaveCount(2);
  expect(errors).toEqual([]);
});
