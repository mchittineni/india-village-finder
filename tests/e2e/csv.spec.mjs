import { readFile } from "node:fs/promises";
import { test, expect, openState } from "./fixtures.mjs";

test("download the open mandal by keyboard", async ({ page }) => {
  await openState(page, "telangana", "#v=909878");
  await expect(page.locator("#panel")).toContainText("LGD 909878");
  await page.locator("#breadcrumb .crumb").nth(2).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const button = page.getByRole("button", { name: "Download list (CSV)" });
  await button.focus();
  const pending = page.waitForEvent("download");
  await page.keyboard.press("Enter");
  const text = await readFile(await (await pending).path(), "utf8");
  expect(text.startsWith("\uFEFFState,District")).toBe(true);
  expect(text).toContain(",909878,");
  expect(text.trimEnd().split("\r\n").length).toBe(
    (await page.locator("#panel button.row.clickable").count()) + 1
  );
});
