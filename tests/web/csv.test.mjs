import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTemplate } from "./load.mjs";

test("mandal CSV preserves native names, escaped fields and missing PINs", () => {
  const csv = loadTemplate("csv.js").VF_CSV;
  assert.equal(
    csv(
      "S",
      "D, East",
      "M",
      [
        ['A "name"', 0, 123, 0, 123456],
        ["B", 0, 124, 0]
      ],
      { 123: "గ్రామం" },
      { 123: "fallback", 124: "गाव" }
    ),
    '\uFEFFState,District,Mandal,Village,Native name,Village code,Pincode\r\nS,"D, East",M,"A ""name""",గ్రామం,123,123456\r\nS,"D, East",M,B,गाव,124,\r\n'
  );
});
