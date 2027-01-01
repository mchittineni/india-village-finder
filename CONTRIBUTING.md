# Contributing

Thanks for your interest in improving **Village Finder**! 🇮🇳🗺️

There are two kinds of contributions, and they work a little differently.

## 1. Report a data problem (no coding needed)

The village / mandal / district / pincode data comes from the **Local Government
Directory (LGD)**. If something is wrong or missing:

- Open a **[Data correction issue](../../issues/new?template=data_correction.yml)**: tell us
  the state, district, mandal, village, and what's wrong vs. what it should be.
- For errors in the _source_ records, please also report them to
  [lgdirectory.gov.in](https://lgdirectory.gov.in) so they're fixed upstream for everyone.

We don't hand-edit data files (they're regenerated automatically); instead we fix the
mapping logic or flag the upstream record.

## 2. Contribute code

```bash
git clone https://github.com/mchittineni/india-village-finder
cd india-village-finder/scraper
python3 -m venv .venv
./.venv/bin/pip install -r requirements-dev.txt
./.venv/bin/python -m pytest tests -v      # make sure tests pass
```

- The map UI lives in **`scraper/web_template/`** (single source of truth); never edit
  `*/web/*.js|css|html` directly; they're generated copies. Run
  `python scraper/pipeline.py --offline --no-verify` to regenerate them.
- The data pipeline is in **`scraper/`**; see [`scraper/README.md`](scraper/README.md).
- CI follows an **actions/ + workflows/ split**: steps shared by several workflows
  (toolchain setup, the data.gov.in outage-skip contract, publishing to and
  overlaying from `data/*` branches) live as local composite actions in
  **`.github/actions/`**; each workflow in `.github/workflows/` keeps only its
  unique logic. Conventions: third-party actions are SHA-pinned, and inputs are
  bound to `env:` rather than interpolated into `run:` scripts (injection).
- **Where outputs land:** the LGD village data and neural native names go through
  reviewed PRs to `main`; regenerable artifacts (boundary tiles, parcel indexes,
  OSM name seeds, mandi prices) are published to dedicated `data/*` branches and
  overlaid at deploy/build time; see the README's review-flow section.
- **UI strings** go through `t()`: add every new key to **all eight** languages in
  `scraper/web_template/i18n.js` (`tests/test_i18n_parity.py` enforces this).
- **Accessibility floor** for new UI: ≥44 px tap targets, 16 px text, AA contrast,
  a visible `:focus-visible` state, translated `aria-label`s, inline SVG icons (no
  emoji as icons), and it must work at 390 px wide.
- **Formatting & linting**: run `npm run format` (Prettier + Black), then
  `npm run check` before pushing, which runs everything CI runs: formatting,
  ESLint + Ruff (`npm run lint`) and the JS + Python tests (`npm run test`).
- **Web UI changes** go in `scraper/web_template/` and are copied into each
  `<state>/web/` by the pipeline. For a UI-only change, copy them yourself:
  `for s in andhra_pradesh telangana karnataka tamil_nadu kerala maharashtra; do cp scraper/web_template/* $s/web/; done`.
  CI fails if a copy drifts from the template. Unit tests for the template's pure
  helpers live in `tests/web/`.
- **Browser tests** for the main path (open a state, search, open a village,
  keyboard, load errors, axe) live in `tests/e2e/` and run in Chromium with
  Playwright: `npx playwright install chromium` once, then `npm run test:e2e`.
  Outside hosts get fixed replies, so the tests need no network. CI
  runs them in the `e2e` job and uploads screenshots and traces when they fail.
- **Map and search libraries** are in `vendor/`, one folder per version, and are not
  edited. To update one, add the new folder, change the path and `integrity` hash in
  `scraper/web_template/index.html`, copy the template and delete the old folder.
- Preview locally: `python3 scripts/serve.py` from the repo root (supports HTTP range
  requests for the parcel layer), then open `http://localhost:8000/`.

### Pull requests

1. Branch off `main` (`feat/…`, `fix/…`, `docs/…`).
2. Use clear, imperative [Conventional Commits](https://www.conventionalcommits.org/)
   messages with a type prefix and optional scope: `feat:`, `fix:`, `docs:`, `test:`,
   `ci:`, `build:`, `refactor:`, `style:`, `chore:` (e.g. `fix(web): …`).
3. Keep changes focused; update docs/tests as needed.
4. Make sure every CI check passes: **`data-validation`**, `lint`, `js-tests` and `e2e`.
5. Open a PR using the template. PRs are **auto-labelled** by the paths they touch.
   A maintainer (and/or GitHub Copilot) reviews before merge; `main` is protected,
   so everything lands via a reviewed PR.

### Good places to start

Look for [`good first issue`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
and [`help wanted`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) labels.
Ideas: adding a new state, improving village coordinate coverage, or new features on
the village detail view.

## Code of conduct

By participating you agree to our [Code of Conduct](CODE_OF_CONDUCT.md).
