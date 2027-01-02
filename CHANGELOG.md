# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Releases are published automatically by
[`release.yml`](.github/workflows/release.yml): a **data refresh** is a _patch_,
**adding a new state** is a _minor_, and a breaking change is a _major_. Every
release attaches downloadable datasets; see [Releases][releases].

## [Unreleased]

### Added

- **Maharashtra**, the sixth state (LGD code 27): 35 districts, 358 talukas and
  44,806 villages, all with PIN codes. That brings the total to 125,174 villages.
  - **App and data:** a map app in `maharashtra/web/`, the
    `maharashtra_villages.csv` download, and Maharashtra in the public JSON API.
    Mumbai city has no villages in LGD, so it is drawn on the map but not listed.
  - **Boundaries and locations:** all 35 districts and 355 of 358 talukas have
    map shapes (Andheri, Borivali and Kurla do not yet). 4,301 villages (9.6%)
    have a point from GeoNames; the rest pin to their taluka.
  - **Marathi names:** 4,348 villages have a verified spelling, from
    OpenStreetMap or the curated district names. The others use rule-based
    spelling until the neural-names workflow runs.
  - **Land parcels:** MRSAC survey plots, matched to villages by LGD code, with
    a link to Mahabhunakasha. They appear once the cadastral mirror has run.
  - **Map layer:** groundwater prospects now cover Maharashtra.
- **Marathi (मराठी)** as the eighth UI language in every state app, with its own
  place-name spelling rules (-pur → पूर, -gaon → गाव, Bk. → बु., Kh. → खु.).
  Farmer-scheme names are fetched in Marathi too.
- The data refresh, native-name, OSM-name, cadastral-mirror and parcel-index
  workflows now include Maharashtra (`--state mh`).

### Fixed

- **Opening Mandi prices, Schemes or Land parcels left keyboard focus behind**
  (#261). Focus now moves to the panel's title. Escape or the close button closes
  the panel and returns focus to the tile that opened it.
- **The map stopped working when unpkg.com or jsDelivr had a problem.** The map and
  search libraries are now served from this site, in the same versions as before.
- **Native-names workflow** (#258). The install step keeps the CPU build of torch
  2.2.2, so the transliteration model loads again, and the job now loads the
  model before it saves the environment to the cache.
- **Marathi names with shared endings** (#249). The map and Maharashtra CSV
  now use spellings such as पट्टी in Akkarpatti when Marathi has no override.
- **Marathi village names** (#246). Wadi, Khed, Peth and Gaon now use their
  Marathi place-name spellings when they appear as whole words on the map
  and in the Maharashtra CSV.
- **Villages in Mumbai Suburban did not open** (#244). A village with no known
  location now opens without a pin, and leaves out the tools that need one.
- **"Near me" in Mumbai opened a village in another district** (#245). It now
  stays in the district you are in, and says so when that district has no villages.
- **Clearing the search hid the open village** (#234). The panel went back to the
  mandal's list; it now returns to the village you had open.
- **Weather could stay a day old in an open tab** (#236). A saved forecast is now
  fetched again on the first lookup after 30 minutes.
- **Soil, weather and nearby panels could load forever** (#179). They now offer
  the retry button after 20 seconds (soil) or 10 seconds (weather, nearby).
- **A slow district could be drawn over the view you had moved to** (#123). It is
  now dropped when it finishes loading late.
- **Mandi prices and the parcel list stayed open for the previous village**
  (#214). Both now close when you open another village.
- **Refresh summaries hid native-name changes** (#224). They now list each
  changed village with its old and new spelling.
- **`coords.json` was rewritten when nothing had changed** (#226).
  `enrich_coords.py` now writes it in the same format as the pipeline.
- **The live LGD check failed for a district with no villages.** It now accepts a
  missing district only when LGD lists no sub-districts for it, as with Mumbai
  city; any other missing district still fails.
- Keyboard users can keep focus on a map area, open it with Enter or Space,
  and Tab past the map (#108).
- **"Find nearby services" never tried the backup server when the main one was
  slow** (#235). Each OpenStreetMap server now gets 10 seconds. A request that
  runs out of time is cancelled and the next server is asked, so the retry
  button appears only after both have failed.
- **Clicking a land parcel closed the selected village in GeoJSON boundary mode**
  (#113). Parcel identification now takes priority over district and mandal
  navigation, preserving the current village panel and map zoom. Clicks on the
  already-open mandal also leave the village open.
- **The map legend showed impossible ranges such as "19–18"** (#233). In 16
  districts two colour limits are equal, which leaves a class with no mandals.
  The legend now skips that class; the other rows keep their colours.

### Documentation

- **The README is easier to read.** It now starts with links to each state's map and
  CSV, three steps, a table of what you can find, a screenshot and common questions.
  Technical detail moved into sections you can expand.
- README, `DATA_LICENSE.md`, `CITATION.cff`, contributing guide, hosting and API
  docs, `notes/` and the issue forms now cover Maharashtra and Marathi. The data
  correction form lists all six states instead of two.

## [1.5.22]; 2026-12-27

Covers v1.5.21 (LGD data refresh of 21Dec2026) and v1.5.22 (LGD data refresh of
27Dec2026; village counts unchanged at AP 17,954 · TG 11,285 · KA 30,753 ·
TN 18,710 · KL 1,666), plus the code changes below.

### Added

- **Search shortcut** (#154): press `/` to focus search, which also reopens a
  collapsed side panel. Esc clears the search.
- **Fertilizer price end date** (#181): the farm-inputs block shows how long the
  prices are valid, and a warning once that date has passed in Indian time.

### Fixed

- **"Find nearby services" could say nothing was nearby when the map server had
  timed out** (#211). It now tries the next server, and offers a retry if all fail.
- **The soil panel said there was no risk when soil pH was unknown** (#212). It now
  leaves that note out.
- **Old search results could replace the page** after clearing the search, or after
  opening a district or mandal and changing language (#213).
- **Weather with only one temperature looked negative, and dry days lost their
  0 mm** (#204). It now shows `↑ 33°C` or `↓ 21°C`, and `—` only when rain data is
  missing.
- **The soil panel called pH 5.5–5.9 "acidic" but showed no acidic-soil
  advice** (#177). The acidic note now uses the same pH < 6.0 limit as the
  label, so both agree; the limit is cited from the Methods Manual: Soil
  Testing in India (2011), p. 78.
- **The weather panel showed "NaN°C", "0–0°C" and a sunny icon for missing
  values** (#176). Any number the forecast leaves out now shows as "—", a
  missing weather code gives no icon or label, and a reply with no current
  conditions and no usable day shows the usual "Couldn't load — tap to retry"
  instead of an invented clear day.
- **Fertilizer prices said "Kharif 2026" after that season ended** (#125). The
  farm-inputs block now shows **Rabi 2026-27** (valid 1 Oct 2026 – 31 Mar 2027),
  and the rates note carries the new NBS per-kg subsidy (N ₹94.21 · P ₹66.11 ·
  K ₹2.38 · S ₹10.42, ₹62,370.02 cr) from the 12 Nov 2026 PIB release. DAP stays
  fixed at ₹1,350 per bag. A new `valid_until` date and test warn when the
  season ends and fail 30 days later, so the next update isn't missed.
- **Andhra Pradesh mandi prices came mostly from other states** (#106).
  data.gov.in's state filter also matched Uttar, Madhya and Himachal Pradesh,
  so 83% of AP's rows (and districts such as Agra and Indore) were from
  elsewhere. `fetch_mandi_prices.py` now keeps only records whose own `state`
  matches and logs how many it dropped.
- **The pipeline can no longer wipe a state** (#111). Cached LGD CSVs are now
  kept per state (`<kind>.<state code>.<YYYY-MM-DD>.csv`), so one state's cache
  is never built as another's, and the newest date really wins (`25Sep2026`
  used to sort after `13Dec2026`). An empty answer from data.gov.in fails the
  run, and every state is checked before any is written: 0 villages, or a drop
  of more than 10% against the committed build, stops with an error. A new
  `--force` flag accepts a real drop. Old cache files are ignored; run once
  without `--offline` to refill the cache.

### Tests

- Unit tests for the nearby, soil and weather replies, including missing values and
  failed servers (#184).

### Documentation

- README, contributing guide, PR template, scraper README, state READMEs,
  `CITATION.cff` and the `notes/` architecture pages brought up to date with
  the December changes: browser tests and the full CI job list, the labeler
  workflow, the `datagov-freshness` gate, follow-up data workflows dispatched
  once per refresh, `config.js` built from `config.py` only, the stale-mandi
  banner, the public API builder, `scripts/serve.py` for local preview, and
  weekly (not daily) mandi snapshots.
- The `CODEOWNERS` comment now says that an owner's review is requested, not required
  (#208).

## [1.5.20]; 2026-12-21

Covers v1.5.19 (LGD data refresh of 25Sep2026) and v1.5.20 (LGD data refresh
of 20Dec2026; counts unchanged at AP 17,954 · TG 11,285 · KA 30,753 · TN 18,710
· KL 1,666), plus the code changes below.

### Added

- **Public read-only API** (`/api/v1`): static JSON for every state, district,
  sub-district, village (by LGD code) and PIN code, generated on each Pages
  deploy by `scraper/build_api.py` (not committed) and served with CORS `*`.
  Documented in [`docs/public-api.md`](docs/public-api.md) with an OpenAPI 3.1
  contract in [`docs/openapi.yaml`](docs/openapi.yaml).
- **Screen-reader & keyboard access to the map**: district and mandal/taluk
  polygons are focusable buttons named "<region>, N villages"; Enter/Space
  drill in, focus shows the same highlight + tooltip as hover. A polite live
  region announces each navigation ("Guntur: 57 mandals"), the active
  breadcrumb carries `aria-current`, the map is a labelled region, and a
  "Skip to search" link is the first Tab stop (all translated into 7 languages).
- **Content-Security-Policy** on every state app: scripts only from the site
  and the two pinned, SRI-checked CDNs (no inline script / `eval`), plus
  `object-src 'none'`, `base-uri 'self'` and a strict referrer policy.
- **Quality gates in CI**: new `lint` job (Prettier, Black, ESLint, Ruff) and
  `js-tests` job (`node:test` unit tests for the template's pure helpers + a
  check that every `<state>/web/` copy matches `scraper/web_template/`).
  `npm run check` runs the same gates locally.
- **Village detail view**: selecting a village opens it in the side panel with
  large one-tap tiles: Weather & forecast, Soil & fertilizer, Mandi prices,
  Govt schemes, Find nearby services, Show land parcels, Directions (Google
  Maps, only when the village has a precise point) and Share. Results open in
  place below the tiles; the map popup is now an info-only label.
- **Near me**: a button beside search uses browser geolocation (never sent
  anywhere) to find the mandal/taluk you're in (point-in-polygon on
  `mandals.geojson`), pre-selects the closest village with a known point and
  drops a "you are here" dot.
- **Shareable village links**: `#v=<LGD village code>` opens that village; the
  hash follows the selection via `history.replaceState`, and the Share tile uses
  the Web Share API or copies the link.
- **Satellite base map** (Esri World Imagery) alongside the street map in the
  layers control; the choice is remembered (`localStorage.vf_base`).
- **"How to find your village"** help card on each state's first screen.
- 15 UI strings in all seven languages (`near_me`, `locating`, `loc_denied`,
  `loc_unavailable`, `loc_outside`, `help_title`, `help_1`–`help_3`,
  `vd_tools`, `directions`, `share`, `link_copied`, `map_street`,
  `map_satellite`).
- **Browser tests** (`tests/e2e/`, Playwright + axe in Chromium) for the main
  path: open a state, search, open a village, keyboard use, load errors and an
  accessibility scan. They run in a new `e2e` CI job that uploads screenshots
  and traces on failure (`npm run test:e2e`).
- **Stale mandi warning**: the mandi panel shows an "out of date" banner when
  the snapshot is more than 2 days old (`VF_MANDI.ageDays`).
- **`datagov-freshness` gate** in `update-data.yml`: the run fails when
  data.gov.in hasn't answered for more than 14 days, so a long outage can't hide
  behind clean skips.
- A test that each `<state>/web/config.js` matches what `scraper/config.py`
  builds today.

### Changed

- **Phone layout** (≤820 px): the map sits on top (40dvh) with the list below
  instead of the panel covering the map; the collapse button toggles a bigger
  map; mandi / schemes / parcel lists open as bottom sheets; state chips,
  breadcrumb and footer hide once you drill in.
- **Accessibility**: ≥44 px touch targets, 16 px base text (search no longer
  zooms on iOS), muted text raised to `#64748b` for WCAG AA contrast, a global
  `:focus-visible` ring, `prefers-reduced-motion` support, translated
  `aria-label`s and a `role="status"` toast.
- The selected mandal is drawn as an outline with a see-through fill so the
  base map's village names show inside it; the state chips scroll on one line.
- **Landing page**: the state picker now comes before "How it works", feature
  icons are inline SVG instead of emoji, and muted text meets AA contrast.
- Weather, soil and nearby lookups share one loader (`loadInto`) with a single
  loading / tap-to-retry path.
- `config.js` is built from `scraper/config.py` only; the footer's data date and
  counts now come from `meta.json`, so a refresh no longer rewrites `config.js`.
- The four follow-up data workflows (boundary tiles, parcel indexes, cadastral
  mirror, OSM names) are started once by `update-data.yml`, and only when the
  refresh found new data; the parcel-index build skips unchanged states.
- The PR labeler runs on `pull_request` instead of `pull_request_target`.

### Fixed

- **Blank base map**: CARTO's keyless `light_all` tiles now return an "API key
  required" image, so the map background was empty on the live site. The
  default base map is now OpenStreetMap's standard tiles.
- **OSM name harvest**: a failing Overpass query for one state no longer wipes
  every state's names; the workflow restores the last harvest first and has a
  longer timeout.
- The `update-data.yml` tests step now fails when pytest fails.
- The local dev server (`scripts/serve.py`) has a larger listen backlog, so
  parallel browser tests don't get refused connections.

### Removed

- Dead popup-era code: the trigger-button handling in the weather / soil /
  nearby loaders, unused CSS (`.badge*`, `.vpop-nb`, `.vpop-wx`,
  `.vpop-parcels-btn`, popup RTL rules, `--radius`), four unused i18n keys
  (`rural`, `urban`, `villages_per_area`, `loading_data`), and in the pipeline
  two unused imports plus the unused `config.CODE_BY_SLUG` lookup.

### Documentation

- README, architecture notes, API intro, cadastral-hosting guide, state READMEs,
  contributing guide, PR template and security policy updated for the new UI;
  stale references to the retired `update-mandi-prices.yml` /
  `update-farmer-schemes.yml` workflows now point at the `mandi-prices` /
  `farmer-schemes` jobs of `update-data.yml` (which snapshot weekly, not daily);
  language count corrected to seven; cadastre docs now cover all five states.

## [1.5.18]; 2026-09-20

Covers the automated releases v1.5.3–v1.5.18, which were published by
`release.yml` without changelog entries. Most were weekly LGD data refreshes
(village counts now AP 17,954 · TG 11,285 · KA 30,753 · TN 18,710 · KL 1,666 as
of 20Sep2026) and weekly IndicXlit native-name regenerations. Notable changes:

### Added

- Staged progressive loading: districts paint first (Stage 1) while villages,
  mandal polygons and sidecars stream in the background (Stage 2), plus a Cache
  Storage layer for return visits (`9157ae3`, landing `47c9afb`).
- Deterministic `(norm(name), village_code)` ordering and persistent master
  sidecars (`coords_master.json`, `names_translit_master.json`) so verified
  points and names are never wiped by a refresh.

### Changed

- One weekly `update-data.yml` publishes village data (reviewed PR), mandi
  prices and farmer schemes; boundary tiles, parcel indexes, cadastral mirrors
  and OSM name seeds now run concurrently after it finishes (#90, #91).
- CI actions bumped (checkout, cache, labeler, stale, action-gh-release,
  deploy-pages) and the CI Node version pinned.

### Fixed

- Live-site village list rendering (#90); `transliterate_batch` module export
  and a guarded data.gov import in the scraper.

### Security

- Landing-page village total rendered with DOM text nodes instead of HTML, and
  the template's `esc()` hardened.

## [1.5.2]; 2026-07-15

### Changed

- Updated `.github/workflows/update-data.yml` to run weekly instead of daily.
- Integrated `.github/workflows/regenerate-native-names.yml` to run directly as a chained reusable workflow after the data refresh completes.
- Updated the neural native name regeneration workflow to commit and push changes directly to the automated PR branch (`data/auto-refresh`) when chained.
- Removed the independent scheduled cron trigger from `regenerate-native-names.yml` to prevent duplicate runs on Sundays.
- Updated README and architecture notes to reflect the new weekly schedule and workflow chaining.

## [1.5.1]; 2026-07-15

### Changed

- **Village counts rebased** by the 15Jul2026 LGD dump, including the first refresh of Kerala's village data.

## [1.5.0]; 2026-07-14

### Changed

- `regenerate-native-names.yml` reworked for speed: one runner per state
  (matrix, like the daily refresh), the CPU-only PyTorch wheel instead of the
  multi-gigabyte CUDA stack, and three caches persisted between runs (the
  built venv, the IndicXlit model weights, and a per-state transliteration
  cache keyed by beam width). A rerun only sends never-seen names through the
  model, so the weekly job drops from 75+ minutes to roughly the largest
  cold state once, then minutes.
- Groundwater-prospects overlay now includes Bhuvan's `KL_LGEOM` layer
  (verified live) so the overlay covers Kerala too.

### Fixed

- Kerala (`kl`) added to the dispatch state choices of
  `regenerate-native-names.yml` and `seed-osm-names.yml` (both are proper
  dropdowns now) and to the `--state` help text of five scraper scripts and
  the README pipeline flags; the registry-driven code already handled it.

### Added

- **Kerala** (LGD state `32`): the fifth state: 14 districts, 78 taluks and
  1,357 revenue villages with pincodes, district/taluk boundary polygons,
  GeoNames coordinates (~17%), CSV export, and its own map app at `kerala/web/`
  (teal accent, Taluk terminology). Verified against the live LGD portal.
  Mandi prices, farmer schemes, OSM name seeds and neural names flow in
  automatically from the existing config-driven workflows.
- **Malayalam (മലയാളം)** as the seventh UI language across **all** states:
  a full `DICT.ml` translation set and Malayalam in the rule-based
  transliteration engine; retroflex t/d as in Kerala's English spellings
  (Kottayam → കോട്ടയം style), m-only anusvara (Rampur → റാംപൂർ), word-final
  chillu letters (Kannur → കണ്ണൂർ), a `zh` → ழ/ഴ digraph, and Kerala
  place-name morphemes (`-kulam`, `-kara`, `-kode`, `-kad`, `-chery`,
  `-ssery`, `-kavu`) that don't alter other languages' output. Malayalam is
  wired through every script-validation gate (pipeline, OSM seeds, neural
  names, review-queue harvest) and IndicXlit's `ml` model.
- **Land parcels for Tamil Nadu and Kerala**: cadastre blocks for TNGIS
  (824 MB, survey numbers + LGD village codes → full per-village highlight,
  jump and FMB flow like Karnataka) and Bhuvan Kerala (143 MB, survey numbers
  only → parcel layer + tap popups; the per-village button is hidden since the
  tiles carry no village identity). Both added to the weekly R2 mirror; FMB
  portals wired: TN e-Services (Patta/FMB) and Kerala's Ente Bhoomi (e-Rekha).
  `build_parcels_index.py` now also keys directly by LGD village code where
  tiles carry it (TN/KA) and skips survey-number-only sources cleanly.
- **Redesigned landing page**: a "How it works" three-step flow (pick a
  state → find your village → tap for weather/soil/mandi/schemes/parcels), a
  what-you-get feature grid with data sources, native-language tags on the
  state cards, and the Kerala card; totals now sum five states.

## [1.4.2]; 2026-07-14

### Changed

- **Village counts rebased** by the 14Jul2026 LGD dump.

## [1.4.1]; 2026-07-13

### Added

- **Per-village override scope** in the transliteration review loop; a review
  note can now say `scope: code` so the verified spelling merges into the new
  `scraper/translit_overrides_by_code.json`, keyed by LGD village code, and
  pins to exactly that village (for translated/descriptive forms that must not
  propagate); the `scope: name` default still merges by English name into
  `translit_overrides.json` so one fix reaches every same-named village.
  `harvest` now also errors when two name-scoped notes disagree about the same
  name instead of letting the last one win, and the pipeline reads the pins
  ahead of the name-keyed seeds when filling authoritative `names.json`.
- **First harvested batch of human-verified village names** from the review
  queue; verified spellings across all four states merged into the overrides
  layer (including one per-village pin), shipping on the next data refresh.

## [1.4.0]; 2026-07-13

### Added

- **Blog cross-posting**: `publish-blog.yml` turns every GitHub Release into a
  blog post (`scraper/blog_post.py`: evergreen project intro + the version's
  CHANGELOG section, or the release notes as fallback) and posts it to
  **dev.to** as a draft by default (`DEVTO_API_KEY` secret), with **Medium**
  supported through a legacy integration token (`MEDIUM_TOKEN`; Medium stopped
  issuing new API tokens in 2025; the step summary points to Medium's
  _Import a story_ flow instead). Canonical URLs point at the GitHub release.

- **Soil & fertilizer profile**: from a pinned village, the point's soil type
  (WRB group + Indian common name + texture bucket), pH and organic carbon from
  the ISRIC SoilGrids 250 m point API (`web/soil.js`, keyless, CC BY 4.0; the
  same source as the soil map overlay), plus the all-India balanced N-P-K
  guideline (4:2:1) and an indicative nutrient note derived by standard
  agronomic rules (alkaline → zinc-deficiency risk; acidic → phosphorus
  fixation/liming; very sandy → split doses). Localised in all six UI
  languages and always framed as a model estimate to confirm with a Soil
  Health Card test.
- **`notes/` knowledge vault**: an Obsidian-compatible Markdown vault holding
  the project's institutional knowledge: per-source dossiers (endpoints, auth
  quirks, failure modes, verification dates), a dated decision log with the
  why behind non-obvious choices, architecture maps and curated reference
  numbers. Plain wikilinked Markdown, readable on GitHub; `notes/.obsidian/`
  (per-user workspace state) is git-ignored.
- **Transliteration review queue in the vault**;
  `scraper/translit_review.py generate` writes one Obsidian note per village
  where the neural (IndicXlit) and rule-engine names disagree
  (`notes/translit-review/`, both candidates in the frontmatter); after human
  verification, `harvest` merges the confirmed spellings into
  `translit_overrides.json`; the highest-priority name layer; with
  script-range validation so a wrong-keyboard slip can't reach production.
  Queue seeded with the first 40 disagreements across the four states.

## [1.3.0]; 2026-07-13

### Added

- **Farmer schemes panel**: the government schemes a farmer can apply for (the
  state's own + Central, "Agriculture, Rural & Environment"), with scheme names in
  all six UI languages, grouped Central/State, searchable, each entry linking to its
  how-to-apply page on [myScheme](https://www.myscheme.gov.in/).
  `scraper/fetch_farmer_schemes.py` + `update-farmer-schemes.yml` snapshot the
  myScheme search API weekly to the `data/farmer-schemes` branch; the app
  (`web/schemes.js`) fetches it at runtime.
- **Farm-inputs reference**: the schemes panel also shows the notified fertilizer
  prices (statutory urea MRP, NBS-subsidised DAP; curated per season in
  `config.FARM_INPUTS`) with links to the official fertilizer-stock (iFMS/urvarak)
  and Soil Health Card portals. Live stock/soil feeds were evaluated and skipped;
  urvarak.nic.in drops connections and the SHC portal blocks automation.

## [1.2.12]; 2026-07-13

### Fixed

- **Stale precise-coordinate entries broke data validation**: `coords.json` is
  regenerated only by the monthly `enrich_coords.py` run, so daily LGD refreshes
  orphan entries as villages are dropped/renumbered upstream (990 stale codes across
  the four states by this refresh). The pipeline now prunes it against each run's
  village codes, like the native-name sidecars.

### Changed

- **Village counts rebased** by the 13Jul2026 LGD dump; a large upstream
  renumbering wave (AP 15,314 · TG 10,075 · KA 26,319 · TN 16,332 villages;
  AP gained a mandal, 688).

## [1.2.11]; 2026-07-12

### Changed

- Neural native names regenerated (IndicXlit) on the refreshed data.
- Dependabot bumps: `actions/labeler` 6.2.0, `actions/stale` 10.4.0.

## [1.2.10]; 2026-07-10

### Added

- **Agromet weather panel**: from a pinned village, current conditions plus a 7-day
  agricultural forecast (min/max °C, rainfall, rain probability) via the keyless,
  CORS-enabled [Open-Meteo](https://open-meteo.com/) API (`web/weather.js`), localised
  in all six UI languages.
- **Live mandi (APMC) prices**: the day's market quotes for the village's district
  (commodity/variety, min–max and modal ₹/quintal, grouped by market, with district
  switcher and commodity search). `scraper/fetch_mandi_prices.py` +
  `update-mandi-prices.yml` snapshot the Agmarknet data.gov.in feed daily to the
  `data/mandi-prices` branch; the app (`web/mandi.js`) fetches it at runtime and
  fuzzy-matches LGD district names to Agmarknet's spellings.
- **Sub-survey / FMB sketch link**: the cadastral parcel popup can copy the parcel's
  identifiers and open the state's land-records portal (BhuNaksha AP / Bhu Bharati TG /
  Bhoomi KA, configured per state via `cadastre.fmb`). None of the portals accepts URL
  prefill, so the copied details are re-entered there.
- **Groundwater & soil map overlays**: a Leaflet layers control with Bhuvan's RGNDWM
  groundwater-prospect WMS (all four states) and ISRIC SoilGrids' WRB soil-class WMS,
  defined once in `config.MAP_OVERLAYS`. (CGWB/India-WRIS was evaluated and skipped;
  its GIS stack is currently unreachable.)

### Changed

- **CI refactored to an actions/ + workflows/ split**: the steps every workflow
  repeated (Python/Node setup + dependency install, the data.gov.in exit-75
  outage-skip contract, data-branch publish/overlay) now live as local composite
  actions under `.github/actions/` (`setup-pipeline`, `datagov-fetch`,
  `publish-data-branch`, `overlay-data-branches`); each workflow keeps only its
  unique logic (~95 lines of duplication removed across 10 workflows).
- **Regenerable artifacts moved off main to `data/*` branches**: boundary vector
  tiles (`data/boundary-tiles`), parcel indexes + village points
  (`data/parcels-index`) and OSM name seeds (`data/osm-names`) are now published
  by their workflows like the mandi snapshots, instead of through reviewed PRs
  that only ever rubber-stamped machine output. Pages deploys and release zips
  overlay the branches back in; pipeline runs overlay the OSM seeds at build
  time; the app already tolerates the files' absence locally. The LGD village
  data and neural native names keep the reviewed-PR path (dataset of record;
  the daily pipeline prunes and tests validate the neural names against it).
- Documentation brought current across the board: refreshed stats, the data.gov.in-era
  data-source tables, AP/TG/KA cadastre coverage, the new workflows, and a
  "live third-party layers" licensing section in `DATA_LICENSE.md`.

## [1.2.9]; 2026-07-10

### Added

- **Parcel GPS coordinates in the popup**: a cadastral parcel popup now shows the
  clicked point's coordinates with copy and open-in-Google-Maps actions.

### Fixed

- **The daily data refresh was silently broken since the data.gov.in migration**;
  three stacked issues resolved:
  - api.data.gov.in's WAF answers HTTP 502 to python-requests' default User-Agent;
    the fetch now identifies itself with a project-specific User-Agent.
  - `create-pull-request`'s `add-paths` wildcards are git pathspecs (no shell-style
    directory expansion) and matched **zero files**, so refreshed data was committed
    nowhere and no PR appeared while the workflow stayed green; now `**`-suffixed.
  - The offline native-name sidecars (`names_translit.json`, `regions_native.json`)
    go stale when LGD renumbers villages/mandals; the pipeline now prunes them
    against each run's fresh codes.
- `build-parcels-index.yml` detected changes with `git diff`, which is silent for
  untracked first-run outputs; switched to `git status --porcelain`.

### Changed

- **Village counts rebased** by the first LGD refresh served from the data.gov.in
  feed (AP 14,715 · TG 10,983 · KA 26,753 · TN 15,833 villages).

## [1.2.8]; 2026-07-05

### Added

- **Telangana & Karnataka land parcels**: cadastral survey plots for two more
  states: TRACGIS Bhunaksha (TG) and KGIS (KA) extracts (**CC0**, via
  `ramSeraph/indian_cadastrals`), mirrored to R2 alongside AP's. KGIS tiles carry no
  place names, so KA highlights a village's parcels by LGD village code.

### Changed

- Neural native names regenerated (IndicXlit) and boundary vector tiles rebuilt on the
  refreshed data.

## [1.2.7]; 2026-07-02

### Added

- **All-state boundary vector tiles**: `build_boundary_tiles.py` tiles every state's
  district/mandal polygons into one PMTiles archive (`tiles/boundaries.pmtiles`) so
  the app can stream shapes per view instead of downloading whole GeoJSON files.
  Off by default (`config.BOUNDARY_TILES["enabled"]`), testable live with `?bt=1`,
  rebuilt monthly in CI.
- **Human-verified native-name seeds**: a shared per-state registry
  (`scraper/config.py`) plus OpenStreetMap name harvesting (`seed_osm_names.py`) and
  manual `translit_overrides.json`; both are preferred over the neural model, so
  committed OSM names upgrade the map/CSV with no PyTorch.

### Changed

- **Data refresh parallelised**: one isolated CI job per state feeding a single
  aggregate reviewed PR, so a failure in one state doesn't block the others.
- Overpass queries now identify the project and honour rate limits.

### Fixed

- Telangana's ISO code (`IN-TS`) in the OSM harvest, and untracked-file change
  detection in the OSM-seed workflow.
- CI hardening: workflow input binding, SHA-pinned actions, `names.json`
  preservation, a CSV guard and fetcher tests.

## [1.2.6]; 2026-07-01

### Added

- **Land parcels (Andhra Pradesh)**: an optional cadastral layer of individual
  survey plots (APSAC, **CC0**), streamed from a PMTiles archive on R2: map toggle,
  per-village parcel selection with a searchable survey-number list, a precomputed
  village→parcel index for precise jumps, and a village coordinate derived from its
  parcels (lifting precise-location coverage). Includes hosting docs and an
  auto-tracking R2 mirror workflow.
- **Whole-project API reference**: JSDoc (web app) + pdoc (pipeline) published to
  GitHub Pages under `/docs/api/` and build-checked on PRs.

### Changed

- **LGD data now comes straight from the official data.gov.in open-data API**: the
  ramSeraph LGD mirror (and its captcha-OCR hop) is removed entirely. A transient
  data.gov.in outage skips the run cleanly (exit 75) instead of failing it.
- Prettier + Black formatting applied project-wide; CI supply-chain hardened
  (SHA-pinned actions, scraper extraction guards, CDN subresource integrity).

## [1.2.5]; 2026-06-28

### Changed

- Neural native names regenerated (IndicXlit) across all four states.

## [1.2.4]; 2026-06-28

### Added

- **Native district, sub-district and state names**: when the state's own language is
  selected, district/taluk/mandal names and the state name now render in native script
  (`web/data/regions_native.json`) instead of going through the rule engine. LGD has no
  local-script column for these, so each is resolved from a same-named village's native
  name where one exists, otherwise IndicXlit (`enrich_native_names.py --regions`). The
  map falls back to the rule engine for anything not yet covered.

## [1.2.3]; 2026-06-28

### Added

- **Neural native village names (AI4Bharat IndicXlit)**: every village now carries a
  native-script name. Where LGD doesn't publish one in-script, it is supplied by a
  trained neural transliteration model instead of the rule engine, shipped as
  `web/data/names_translit.json` (Andhra Pradesh 17,585, Telangana 82, Karnataka
  30,711, Tamil Nadu 17,165 names; **100% village coverage** in each state). The map
  and the CSV resolve a name as **authoritative LGD → neural → rule-based**.

  Measured against LGD's own gold spellings, character accuracy / exact-match jumps
  well past the rule engine:

  | State               | rule engine   | **neural**        |
  | ------------------- | ------------- | ----------------- |
  | Andhra Pradesh (te) | 76.1% / 11.4% | **88.4% / 43.3%** |
  | Karnataka (kn)      | 82.5% / 16.9% | **91.3% / 47.5%** |
  | Tamil Nadu (ta)     | 69.3% / 3.4%  | **81.8% / 21.6%** |

  The model is produced offline by a new tool, `scraper/enrich_native_names.py`, whose
  output is committed; the heavy dependency lives in `scraper/requirements-translit.txt`
  and is read as plain JSON at build time, so CI, the daily pipeline and the browser
  never load PyTorch. `--eval` scores the model against the authoritative names (an
  independent gold), complementing the rule-engine guard in `translit_eval.mjs`.

## [1.2.2]; 2026-06-26

### Fixed

- Transliteration: a doubled nasal (`nn`/`mm`) now geminates (న్న / మ్మ) instead of
  becoming an anusvara + consonant (Dimma → దిమ్మ, Chennai → చెన్నై).

## [1.2.1]; 2026-06-26

### Changed

- **Morpheme-aware transliteration**: the engine now renders common place-name
  suffixes (`-pur`, `-palli`, `-puram`, `-gaon`, `-pettai`, …) from their canonical
  spelling and nasalises stem-final `n`/`m` before them, rather than going letter-by-
  letter. Measured against LGD's official names, exact-match roughly doubles and
  character accuracy rises a few points per state. A new `scraper/translit_eval.mjs`
  reports the metric and guards it in CI.
- **Native name in every CSV row**: the `<state>_villages.csv` exports now fill
  `Village (Native)` for every village (the authoritative LGD spelling where
  published, otherwise transliteration in the state's script), with a `Native
Source` column recording which. Generated via the shared UI engine
  (`scraper/translit_cli.mjs`), so the CSV and the map agree.

## [1.2.0]; 2026-06-26

### Added

- **Tamil Nadu** (LGD state `33`): 38 districts, 317 taluks and 18,681 villages,
  with pincodes, district/taluk boundary maps and best-effort village coordinates.
- **Tamil (தமிழ்)** added to the language selector, with Tamil-script
  transliteration of place names.
- **Authoritative native village names**: where LGD publishes a village's name in
  the state's own script (`Village Name (In Local)`), it is shipped as `names.json`
  and shown instead of transliteration when that language is selected. Script-
  validated, so Latin/blank entries are dropped (Telangana ~99%, Tamil Nadu/AP
  partial, Karnataka falls back to transliteration).
- **Nearby civic services**: from a pinned village, an on-demand OpenStreetMap
  (Overpass) lookup of nearby hospitals, government offices and police/post/fire.
- **Home navigation**: the brand/◴ icon now links back to the landing page.

## [1.1.0]; 2026-06-26

### Added

- **Karnataka** (LGD state `29`): 31 districts, 240 taluks and 30,771 villages,
  with pincodes, district/taluk boundary maps and best-effort village coordinates.
- Per-state sub-district term: Karnataka shows **Taluk**, Andhra Pradesh and
  Telangana keep **Mandal** (wired through `config.division` + i18n).
- **Kannada (ಕನ್ನಡ)** added to the language selector, with Kannada-script
  transliteration of place names.

### Fixed

- Transliteration: a word-initial `n`/`m` no longer produces an invalid leading
  anusvara (e.g. "Mysuru").

## [1.0.2]; 2026-06-26

### Added

- **Multilingual UI**: English, Telugu, Hindi and Urdu (Urdu right-to-left),
  with best-effort transliteration of place names; the canonical English name is
  kept for hover and search.
- **Pull-request auto-labeller**: labels PRs by the paths they change.

### Changed

- Districts and mandals are now listed **A → Z** (previously by village count).
- Map zoom controls moved to the **top-right** so they clear the sidebar toggle.

## [1.0.1]; 2026-06-26

### Added

- **Pincodes** for ~99.9% of villages (from LGD `pincode_villages`); shown in
  lists and pins, and searchable.
- **Best-effort village coordinates** (~16%) matched via GeoNames and validated
  against the village's mandal; unmatched villages pin at mandal level.
- Individual villages are now **clickable** on the map.

## [1.0.0]; 2026-06-26

### Added

- Initial release: interactive village maps + search for **Andhra Pradesh** and
  **Telangana**, organised by District → Mandal → Village.
- Data pipeline that builds each state from the **Local Government Directory
  (LGD)**, cross-checks counts against the live portal, and proposes refreshes as
  reviewed pull requests.
- Dual licensing; **MIT** for code, **GODL-India** for data.
- Automated, semantically-versioned GitHub Releases with downloadable datasets.
- Community-health files: Contributing guide, Code of Conduct, Security policy,
  and issue / pull-request templates.

[Unreleased]: https://github.com/mchittineni/india-village-finder/compare/v1.5.22...HEAD
[1.5.22]: https://github.com/mchittineni/india-village-finder/compare/v1.5.20...v1.5.22
[1.5.20]: https://github.com/mchittineni/india-village-finder/compare/v1.5.18...v1.5.20
[1.5.18]: https://github.com/mchittineni/india-village-finder/compare/v1.5.2...v1.5.18
[1.5.2]: https://github.com/mchittineni/india-village-finder/compare/v1.5.1...v1.5.2
[1.5.1]: https://github.com/mchittineni/india-village-finder/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/mchittineni/india-village-finder/compare/v1.4.2...v1.5.0
[1.4.2]: https://github.com/mchittineni/india-village-finder/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/mchittineni/india-village-finder/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/mchittineni/india-village-finder/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/mchittineni/india-village-finder/compare/v1.2.12...v1.3.0
[1.2.12]: https://github.com/mchittineni/india-village-finder/compare/v1.2.11...v1.2.12
[1.2.11]: https://github.com/mchittineni/india-village-finder/compare/v1.2.10...v1.2.11
[1.2.10]: https://github.com/mchittineni/india-village-finder/compare/v1.2.9...v1.2.10
[1.2.9]: https://github.com/mchittineni/india-village-finder/compare/v1.2.8...v1.2.9
[1.2.8]: https://github.com/mchittineni/india-village-finder/compare/v1.2.7...v1.2.8
[1.2.7]: https://github.com/mchittineni/india-village-finder/compare/v1.2.6...v1.2.7
[1.2.6]: https://github.com/mchittineni/india-village-finder/compare/v1.2.5...v1.2.6
[1.2.5]: https://github.com/mchittineni/india-village-finder/compare/v1.2.4...v1.2.5
[1.2.4]: https://github.com/mchittineni/india-village-finder/compare/v1.2.3...v1.2.4
[1.2.3]: https://github.com/mchittineni/india-village-finder/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/mchittineni/india-village-finder/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/mchittineni/india-village-finder/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/mchittineni/india-village-finder/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/mchittineni/india-village-finder/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/mchittineni/india-village-finder/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/mchittineni/india-village-finder/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/mchittineni/india-village-finder/releases/tag/v1.0.0
[releases]: https://github.com/mchittineni/india-village-finder/releases
