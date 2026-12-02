// Loads a browser-style template script (it assigns `window.VF_*`) into an
// isolated VM context so its pure helpers can be unit-tested under node:test.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const TEMPLATE = new URL("../../scraper/web_template/", import.meta.url);

/**
 * @param {string} file  Template file name, e.g. "soil.js".
 * @param {object} [extra]  Extra globals (e.g. a fake `fetch`).
 * @returns {object} The sandbox's `window`.
 */
export function loadTemplate(file, extra = {}) {
  const window = {};
  const ctx = vm.createContext({ window, console, ...extra });
  window.window = window;
  vm.runInContext(readFileSync(new URL(file, TEMPLATE), "utf8"), ctx, { filename: file });
  return window;
}
