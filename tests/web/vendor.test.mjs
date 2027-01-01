// The map and search libraries are served from /vendor/, so the page must load
// no script or stylesheet from another host, and every vendored file must match
// the hash in index.html (a mismatch makes the browser refuse the file).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const html = readFileSync(
  new URL("../../scraper/web_template/index.html", import.meta.url),
  "utf8"
);
const tags = html.match(/<script\b[^>]*\bsrc=[^>]*>|<link\b[^>]*rel="stylesheet"[^>]*>/g);
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

test("index.html loads no script or stylesheet from another host", () => {
  const urls = tags.map((t) => attr(t, "src") || attr(t, "href"));
  assert.ok(urls.length > 7);
  assert.deepEqual(
    urls.filter((u) => /^(https?:)?\/\//.test(u)),
    []
  );
});

test("vendored libraries match the hashes in index.html", () => {
  const vendored = tags.filter((t) => t.includes("/vendor/"));
  assert.equal(vendored.length, 7);
  for (const tag of vendored) {
    // The template is copied to <state>/web/, so resolve from a state folder.
    const url = new URL(
      attr(tag, "src") || attr(tag, "href"),
      new URL("../../kerala/web/", import.meta.url)
    );
    const [algorithm, expected] = attr(tag, "integrity").split(/-(.*)/);
    const actual = createHash(algorithm).update(readFileSync(url)).digest("base64");
    assert.equal(actual, expected, url.pathname);
  }
});
