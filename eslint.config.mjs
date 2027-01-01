// ESLint flat config — lints the single-source web template and the Node tooling.
// The generated per-state copies (<state>/web/*.js) are build output and are skipped.
import js from "@eslint/js";
import globals from "globals";

const STATES = ["andhra_pradesh", "telangana", "karnataka", "tamil_nadu", "kerala", "maharashtra"];

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/.venv/**",
      "notes/**",
      "docs/api/**",
      "api/**",
      ".cache/**",
      ...STATES.map((s) => `${s}/**`)
    ]
  },
  js.configs.recommended,
  {
    // Browser scripts loaded with <script defer>: they share one global scope.
    files: ["scraper/web_template/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        ...globals.browser,
        L: "readonly", // Leaflet
        pmtiles: "readonly",
        maplibregl: "readonly",
        Fuse: "readonly",
        protomapsL: "readonly",
        VF_CONFIG: "readonly",
        VF_I18N: "readonly",
        VF_RECENT: "readonly"
      }
    },
    rules: {
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
      eqeqeq: ["error", "smart"],
      // `try { localStorage… } catch (e) {}` is the house pattern for private-mode storage.
      "no-empty": ["error", { allowEmptyCatch: true }],
      // The template is deliberately ES5-style (`var`, function scope) so it parses on
      // older Android WebViews; don't churn it into let/const.
      "no-var": "off",
      "no-implicit-globals": "error"
    }
  },
  {
    files: ["**/*.mjs", "scraper/web_template/**/*.test.js"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: { ...globals.node }
    }
  },
  {
    // Playwright specs run in Node but pass callbacks to page.evaluate(),
    // which run in the browser.
    files: ["tests/e2e/**/*.mjs"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } }
  }
];
