# 🗺️ Village Finder

**Find any village in Andhra Pradesh, Telangana, Karnataka, Tamil Nadu, Kerala or
Maharashtra on a map, and see its weather, soil, mandi prices, government schemes and
land parcels.** Free, no login, works on any phone, in 8 languages.

### 👉 [Open Village Finder](https://mchittineni.github.io/india-village-finder/)

[![Build](https://github.com/mchittineni/india-village-finder/actions/workflows/ci.yml/badge.svg)](https://github.com/mchittineni/india-village-finder/actions/workflows/ci.yml)
[![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-blue.svg)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Data: GODL-India](https://img.shields.io/badge/data-GODL--India-orange.svg)](DATA_LICENSE.md)
[![Latest release](https://img.shields.io/github/v/release/mchittineni/india-village-finder?sort=semver&color=blueviolet)](https://github.com/mchittineni/india-village-finder/releases/latest)
[![Stars](https://img.shields.io/github/stars/mchittineni/india-village-finder?style=flat&logo=github)](https://github.com/mchittineni/india-village-finder/stargazers)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](CODE_OF_CONDUCT.md)
[![Issues welcome](https://img.shields.io/badge/issues-welcome-brightgreen.svg)](https://github.com/mchittineni/india-village-finder/issues/new/choose)
[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/mchittineni)
[![GitHub Sponsors](https://img.shields.io/badge/Sponsor-24292F?style=for-the-badge&logo=githubsponsors&logoColor=EA4AAA)](https://github.com/sponsors/mchittineni)

[Choose your state](#choose-your-state) · [How to use it](#how-to-use-it) ·
[What you can find](#what-you-can-find) · [Questions](#common-questions) ·
[For developers](#for-developers) · [Contribute](#contributing--community)

![A village page: the map on the right, and buttons for weather, soil, mandi prices, schemes and land parcels on the left](docs/images/village-page.png)

## Choose your state

| State              | Map                                                                                | Local language | Districts | Mandals / Taluks | Villages | Spreadsheet                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------- | -------------- | --------: | ---------------: | -------: | --------------------------------------------------------------------------------------------------------------- |
| **Andhra Pradesh** | [Open map](https://mchittineni.github.io/india-village-finder/andhra_pradesh/web/) | తెలుగు          |        28 |              688 |   17,954 | [CSV](https://github.com/mchittineni/india-village-finder/releases/latest/download/andhra_pradesh_villages.csv) |
| **Telangana**      | [Open map](https://mchittineni.github.io/india-village-finder/telangana/web/)      | తెలుగు          |        33 |              617 |   11,285 | [CSV](https://github.com/mchittineni/india-village-finder/releases/latest/download/telangana_villages.csv)      |
| **Karnataka**      | [Open map](https://mchittineni.github.io/india-village-finder/karnataka/web/)      | ಕನ್ನಡ           |        31 |              240 |   30,753 | [CSV](https://github.com/mchittineni/india-village-finder/releases/latest/download/karnataka_villages.csv)      |
| **Tamil Nadu**     | [Open map](https://mchittineni.github.io/india-village-finder/tamil_nadu/web/)     | தமிழ்           |        38 |              317 |   18,710 | [CSV](https://github.com/mchittineni/india-village-finder/releases/latest/download/tamil_nadu_villages.csv)     |
| **Kerala**         | [Open map](https://mchittineni.github.io/india-village-finder/kerala/web/)         | മലയാളം         |        14 |               78 |    1,666 | [CSV](https://github.com/mchittineni/india-village-finder/releases/latest/download/kerala_villages.csv)         |
| **Maharashtra**    | [Open map](https://mchittineni.github.io/india-village-finder/maharashtra/web/)    | मराठी          |        35 |              358 |   44,806 | [CSV](https://github.com/mchittineni/india-village-finder/releases/latest/download/maharashtra_villages.csv)    |

That is **125,174 villages** in six states. Counts come from the government's Local
Government Directory (LGD) and are refreshed weekly. A **mandal** and a **taluk** are the
same level, a group of villages inside a district; each state uses its own word.

## How to use it

1. **Pick your state** from the table above or the [home page](https://mchittineni.github.io/india-village-finder/).
2. **Find your village.** Type its name or PIN code, press **Near me**, or tap your
   district and then your mandal or taluk on the map.
3. **Tap what you need**, such as weather or mandi prices. Tap **Share** to send the
   village's link on WhatsApp or anywhere else.
4. **Download a mandal list.** Open a mandal or taluk and choose **Download list (CSV)**
   above the villages to save their names, native names where available, LGD codes and PINs.

Change the language at the top of the page: English, తెలుగు, ಕನ್ನಡ, தமிழ், മലയാളം, मराठी,
हिन्दी or اردو.

## What you can find

| You want to know                  | What you get                                                          |
| --------------------------------- | --------------------------------------------------------------------- |
| 🌦️ Will it rain this week?        | Weather now and a 7-day forecast                                      |
| 🌱 What is my soil like?          | Soil type, pH, organic carbon and a basic fertilizer guide            |
| 💰 What are crops selling for?    | Mandi prices in your district, updated weekly                         |
| 🏛️ Which schemes can I apply for? | State and central farmer schemes, with links to apply                 |
| 📐 Where is my survey number?     | Land parcels on the map, with a link to the state's land-records site |
| 🏥 What is nearby?                | Hospitals, police, post offices and government offices                |
| 💧 Is there groundwater here?     | Groundwater and soil layers you can switch on                         |

<details>
<summary><b>See every feature in detail</b></summary>

- **A visual map** for each state districts shaded by how many villages they
  contain (a _choropleth_). Click a district to zoom into its mandals; click a
  mandal to list its villages; pick a village to pin it and open its **village
  detail view**: big one-tap tiles for weather, soil & fertilizer, mandi prices,
  government schemes, nearby services, land parcels, directions and share.
- **Built for anyone, on any phone** on screens up to 820 px wide the map sits on top
  with the list below; mandi, schemes and parcel lists open as bottom sheets. Tap
  targets are at least 44 px, text is 16 px, muted text meets WCAG AA contrast, every
  control has a visible keyboard focus ring and motion is reduced when the device asks.
  A short **"How to find your village"** guide greets first-time visitors.
- **Near me** one tap uses the browser's location (never sent anywhere) to open the
  mandal/taluk you're standing in, pre-selecting the closest village with a known point.
- **Shareable village links** every village has its own URL (`…/web/index.html#v=<LGD
code>`); the **Share** tile uses the phone's share sheet (WhatsApp etc.) or copies it.
- **Street or satellite base map** OpenStreetMap by default (local-script village and
  road names), or Esri satellite imagery to recognise your own fields; the choice is
  remembered.
- **Instant search** across every village, mandal and district or by **pincode**.
- **Multilingual UI** switch the interface between **English, Telugu, Kannada, Tamil,
  Malayalam, Marathi, Hindi and Urdu** (Urdu right-to-left). Place names are also rendered in the chosen
  script via a **morpheme-aware** transliteration engine (it renders common place-name
  suffixes like `-pur`/`-palli`/`-puram` from their canonical spelling, not letter-by-
  letter). It's still approximate the canonical English name is always kept on hover
  and used for search but its fidelity is **measured against LGD's official names**
  (`scraper/translit_eval.mjs`) and guarded in CI.
- **Native-script names for every village** when the state's own language is selected,
  each village shows its native name resolved as **authoritative in-script spelling →
  neural transliteration → rule-based transliteration**. The current LGD source (the
  data.gov.in feed) doesn't carry the local-script name column, so names are produced by a
  trained neural model (**AI4Bharat IndicXlit**, committed offline as `names_translit.json`),
  with the rule engine as a final fallback so **every village still carries a native name**.
  The authoritative path remains first in the order and takes precedence automatically if a
  source that publishes official in-script spellings is wired back in. District, sub-district
  and state names render in native script too (`regions_native.json`). The canonical English
  name is always kept on hover and used for search.
- **Instant progressive loading & caching** staged loading architecture renders the map,
  district boundaries and UI chrome in **~100 ms (Stage 1)** while streaming heavy village datasets
  and mandal boundaries in the background (**Stage 2**) without blocking the main thread. A transparent
  browser **Cache Storage API** layer (`window.caches`) serves return visits and state switches in 1–5 ms.
- **Accurate, deletion-resistant data storage** compound sorting `(norm(name), int(village_code))`
  guarantees 100% stable ordering across runs without duplicate-name shuffling. Git-friendly line-by-line JSON
  formatting produces 1-line diffs, and persistent master sidecar archives (`coords_master.json`,
  `names_translit_master.json`) ensure verified coordinates and transliterations are never wiped out.
- **Districts, mandals and villages listed A → Z** for predictable scanning.
- **Pincodes** for ~99.9% of villages (from LGD), shown in lists, search and pins.
- **Village locations** where we can confidently place them (matched via GeoNames and
  validated against the village's sub-district; coverage varies by state, ~8–17%); the
  rest pin at sub-district (mandal/taluk) level.
- **Land parcels (all six states)** an optional cadastral layer showing
  individual survey plots (with survey numbers), streamed from a PMTiles vector archive
  and toggled on the map. Select a village to jump to its plots, and filter the parcel
  list by survey number (AP/TG by name, KA/TN/MH by LGD code; Kerala's tiles carry only
  survey numbers, so it gets the layer + popups without the per-village jump). Data is
  **CC0** from each state's GIS agency (APSAC / TRACGIS / KGIS / TNGIS / Bhuvan / MRSAC no
  owner/farmer information); the tiles must be served from a CORS-enabled host (see
  [`docs/cadastral-hosting.md`](docs/cadastral-hosting.md)).
- **Sub-survey / FMB sketch link** from a parcel popup, one tap copies the parcel's
  identifiers (survey number, village/mandal/district, GPS) and opens the state's
  official land-records portal (BhuNaksha AP / Bhu Bharati TG / Bhoomi KA) where the
  FMB sketch and sub-division ladder live. (None of the portals accepts URL prefill,
  so the copied details are re-entered there.)
- **Nearby civic services** from the village detail view, look up the closest hospitals and
  clinics, government offices, and police/post-office/fire stations, with distance and a
  maps link. Fetched on demand from **[OpenStreetMap](https://www.openstreetmap.org)**
  (rural coverage is uneven, so some villages legitimately return nothing).
- **Agromet weather** from the village detail view, current conditions plus a 7-day
  agricultural forecast (min/max °C, rainfall, rain probability), fetched on demand
  from the keyless **[Open-Meteo](https://open-meteo.com/)** API.
- **Mandi prices** APMC market quotes (commodity / variety, min–max and modal
  ₹/quintal, grouped by market) for the village's district, from the Government of
  India's daily **Agmarknet** feed. The weekly `update-data.yml` run publishes compact
  per-state snapshots that the app fetches at runtime (the panel shows the snapshot
  date, and an "out of date" banner when it is more than 2 days old); a district
  switcher and commodity search cover the whole state.
- **Groundwater & soil overlays** optional map layers: **groundwater prospects**
  (Bhuvan/NRSC lithology–geomorphology, classified by well depth & yield) and
  **soil type** (ISRIC SoilGrids WRB class), togglable from the layers control.
- **Soil & fertilizer profile** from the village detail view, the point's soil type
  (WRB group + the Indian common name black cotton / red / alluvial plus
  texture), pH and organic carbon from the SoilGrids 250 m model, with the
  all-India balanced N-P-K guideline (4:2:1) and an indicative nutrient note
  (e.g. zinc-deficiency risk in alkaline soil) always labelled a model
  estimate to confirm with a Soil Health Card test.
- **Farmer schemes & farm inputs** the government schemes a farmer can apply
  for (the state's own + Central, from the national **myScheme** platform, with
  scheme names in all eight UI languages and each entry linking to its
  how-to-apply page), refreshed weekly plus a quick reference of notified
  fertilizer prices (urea MRP, NBS-subsidised DAP) with links to the official
  fertilizer-stock and Soil Health Card portals.
- **Fresh data, automatically** refreshed from the Government of India's
  **Local Government Directory (LGD)** and proposed as a reviewed pull request,
  so nothing reaches the live site without passing tests and a review.
- **Six independent state apps** `andhra_pradesh/`, `telangana/`, `karnataka/`,
  `tamil_nadu/`, `kerala/` and `maharashtra/` each stand on their own and can be hosted separately.

</details>

## Common questions

<details>
<summary><b>Is it free? Do I need an account?</b></summary>

It is free, with no account and no login. The code is open source.

</details>

<details>
<summary><b>Is this an official government website?</b></summary>

No. It is an independent open-source project that uses official open data. For anything legal or official, check the [LGD portal](https://lgdirectory.gov.in) or your state's land-records site.

</details>

<details>
<summary><b>Does “Near me” store my location?</b></summary>

No. Your browser uses your location to open the right mandal or taluk, and it is never sent to us.

</details>

<details>
<summary><b>Why isn't my village's pin in the exact place?</b></summary>

LGD doesn't publish village coordinates. Where we can match a village confidently, the pin is approximate. Otherwise it sits at the centre of the mandal or taluk.

</details>

<details>
<summary><b>Why does my village's name look slightly wrong in my language?</b></summary>

Many native-script names are generated from the English spelling. You can [report the right spelling](https://github.com/mchittineni/india-village-finder/issues/new?template=data_correction.yml); no coding needed.

</details>

<details>
<summary><b>Something is wrong or missing. How do I tell you?</b></summary>

Open a [data correction](https://github.com/mchittineni/india-village-finder/issues/new?template=data_correction.yml) with the state, district, village and what should change. Very new districts can appear in the list before their map shape is published.

</details>

<details>
<summary><b>Can I download the data?</b></summary>

Yes. Use the CSV links [above](#choose-your-state), which open in Excel or Google Sheets, or get everything from [Releases](https://github.com/mchittineni/india-village-finder/releases/latest). Developers can use the [free JSON API](docs/public-api.md).

</details>

---

## For developers

```mermaid
flowchart LR
    A["LGD data<br/>data.gov.in"] --> B["scraper/pipeline.py"]
    B --> C["Tests"]
    C --> D["Reviewed pull request"]
    D --> E["Live site"]
    D --> F["JSON API"]
    D --> G["CSV downloads"]
```

One pipeline builds every state, from one template and one registry
([`scraper/config.py`](scraper/config.py)). The web apps are plain JavaScript with
Leaflet, with no build step.

**See it on your computer:**

```bash
git clone https://github.com/mchittineni/india-village-finder
cd india-village-finder
python3 scripts/serve.py      # then open http://localhost:8000/
```

| I want to               | Go to                                          |
| ----------------------- | ---------------------------------------------- |
| Use the data in my app  | [Public JSON API](docs/public-api.md)          |
| Change the code         | [Contributing guide](CONTRIBUTING.md)          |
| Understand the pipeline | [`scraper/README.md`](scraper/README.md)       |
| Host the land parcels   | [Cadastral hosting](docs/cadastral-hosting.md) |
| See what changed        | [Changelog](CHANGELOG.md)                      |

## Run it yourself

<details>
<summary><b>Refresh the data and run the tests</b></summary>

You need **Python 3.10+**. Node is only needed if you rebuild map boundaries.

```bash
cd scraper
python3 -m venv .venv
./.venv/bin/pip install -r requirements-dev.txt

# 1) refresh village data for all states (fetches from the data.gov.in LGD API)
./.venv/bin/python pipeline.py

# 2) (occasionally) rebuild the map boundary shapes
./.venv/bin/python build_boundaries.py

# 3) run the data-validity tests
./.venv/bin/python -m pytest tests -v
```

> The data fetch uses the **[data.gov.in](https://data.gov.in/) LGD API**. Without a key
> it falls back to the public sample key, which caps pages at 10 rows — fine for a smoke
> test, not a full build. For real runs register a free key and export it:
> `export DATA_GOV_KEY=<your-key>` (in CI it's the `DATA_GOV_KEY` repo secret).

Handy flags: `--state ap|tg|ka|tn|kl|mh|both`, `--offline` (reuse each state's cached CSVs),
`--no-verify`, `--force` (accept a drop of more than 10% of a state's villages).

The pipeline checks every state before it writes any: a state with 0 villages, or one
that lost more than 10% of its villages since the committed build, stops the run with
an error and nothing is overwritten. Use `--force` only for a real, confirmed change.

**Preview the website locally:**

```bash
# from the repository root (supports HTTP range requests for the parcel layer)
python3 scripts/serve.py
# open http://localhost:8000/
```

</details>

## How the project is organised

<details>
<summary><b>Folders and files</b></summary>

```
.
├── index.html               # landing page → links to all six state maps
├── andhra_pradesh/          # self-contained Andhra Pradesh deliverable
│   ├── data/                #   andhra_pradesh_villages.csv (one row per village)
│   └── web/                 #   the map app (index.html, app.js, i18n.js, nearby.js,
│       │                    #   weather.js, mandi.js, schemes.js, soil.js, styles.css,
│       │                    #   config.js)
│       └── data/            #   regions, villages, meta, coords, names, names_translit,
│                            #   regions_native (.json) + districts/mandals (.geojson)
├── telangana/               # identical structure, for Telangana
├── karnataka/               # identical structure, for Karnataka (sub-districts = Taluks)
├── tamil_nadu/              # identical structure, for Tamil Nadu (sub-districts = Taluks)
├── kerala/                  # identical structure, for Kerala (Malayalam, sub-districts = Taluks)
├── maharashtra/             # identical structure, for Maharashtra (Marathi, sub-districts = Taluks)
├── tiles/                   # all-state boundary vector tiles (PMTiles; optional path)
├── docs/                    # API reference build, public API docs + OpenAPI spec, hosting notes
├── notes/                   # project knowledge vault (Obsidian-compatible Markdown:
│                            #   data-source dossiers, decision log, architecture maps)
├── scraper/                 # SHARED tooling one code path builds all states
│   ├── config.py            #   per-state registry: LGD code, language, cadastre/FMB,
│   │                        #   mandi feed URL, map overlays add a state HERE
│   ├── pipeline.py          #   LGD data → per-state village data (JSON + CSV) + web app
│   ├── lgd_datagov.py       #   fetches LGD data from the data.gov.in open-data API
│   ├── fetch_mandi_prices.py #  Agmarknet mandi-price snapshots (data.gov.in; weekly)
│   ├── fetch_farmer_schemes.py # weekly myScheme farmer-scheme snapshots (multilingual)
│   ├── build_boundaries.py  #   LGD polygons → simplified per-state map shapes
│   ├── build_boundary_tiles.py # all-state boundary polygons → tiles/boundaries.pmtiles
│   ├── build_parcels_index.py #  cadastral tiles → per-village parcel bbox/centroid index
│   ├── enrich_coords.py     #   best-effort precise village coordinates (GeoNames)
│   ├── enrich_native_names.py #  offline neural native names (IndicXlit; villages + regions)
│   ├── seed_osm_names.py    #   harvests human-verified native names from OpenStreetMap
│   ├── lgd_client.py        #   live LGD client, used to verify the dump
│   ├── changelog.py         #   writes the "what changed" summary for refresh PRs
│   ├── release_notes.py     #   release notes + version bump for the auto-release
│   ├── build_api.py         #   static public JSON API (/api/v1), built on each deploy
│   ├── translit_review.py   #   Obsidian review queue for native-name fixes
│   ├── blog_post.py         #   release → dev.to / Medium blog post
│   ├── translit_cli.mjs     #   transliteration bridge so the CSV uses the UI engine
│   ├── translit_eval.mjs    #   scores transliteration vs LGD gold (CI guard)
│   ├── tests/               #   pytest suite: data validity, i18n, API, config.js
│   ├── web_template/        #   single source of truth for the UI (copied per state)
│   └── requirements*.txt    #   runtime · -dev (pytest) · -translit (offline IndicXlit)
├── tests/                   # JS tests: web/ (node:test helpers) + e2e/ (Playwright + axe)
├── vendor/                  # Leaflet, MapLibre GL, PMTiles, Fuse.js (served from our own site)
├── scripts/                 # serve.py (local preview with range requests), docs-index.mjs
└── .github/
    ├── actions/             # local composite actions steps shared by the workflows
    │   ├── setup-pipeline/  #   Python (+ optional Node) toolchain + dependency install
    │   ├── datagov-fetch/   #   run an upstream fetch with the exit-75 outage-skip contract
    │   ├── publish-data-branch/ # commit generated files to a data/* branch (no PR)
    │   └── overlay-data-branches/ # copy data/* branch contents over the working tree
    └── workflows/           # each workflow keeps only its unique logic
        ├── update-data.yml      #   weekly unified refresh (villages, mandi prices, farmer schemes, PR)
        ├── regenerate-native-names.yml # triggered by update-data.yml/on-demand neural names → PR
        ├── seed-osm-names.yml   #   monthly OSM native-name harvest → data/osm-names branch
        ├── build-parcels-index.yml #  rebuilds the village→parcel indexes → data/parcels-index branch
        ├── build-boundary-tiles.yml # monthly boundary vector tiles → data/boundary-tiles branch
        ├── mirror-cadastrals.yml #   mirrors the cadastral tiles to a CORS host (R2)
        ├── ci.yml               #   every PR: data tests, lint, JS unit + browser tests
        ├── labeler.yml          #   labels PRs by the paths they touch
        ├── release.yml          #   publishes a versioned Release with downloadable data
        ├── publish-blog.yml     #   each Release → dev.to blog draft (+ Medium via legacy token)
        ├── docs.yml             #   build-checks the API reference on PRs
        └── deploy-pages.yml     #   publishes the site (main + data/* overlays) + API docs
```

The `scraper/` is shared on purpose: the logic is identical for every state and only
differs by an LGD state code (Andhra Pradesh = `28`, Telangana = `36`, Karnataka =
`29`, Tamil Nadu = `33`, Kerala = `32`, Maharashtra = `27`). Everything a state needs to be hosted lives inside its own folder.

</details>

## Where the data comes from

Everything comes from open government or community sources, mainly the **Local Government
Directory (LGD)**, Ministry of Panchayati Raj.

<details>
<summary><b>Every source, and why we trust it</b></summary>

| Layer                                | Source                                                                                                                                                                      | Why it's trustworthy                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Districts, mandals, villages         | **LGD** (`lgdirectory.gov.in`), Ministry of Panchayati Raj                                                                                                                  | The official Indian government registry of administrative areas. We read it directly from the **[data.gov.in](https://data.gov.in/) open-data API** (captcha-free, refreshed ~daily) no third-party mirror.                                                                                                                                                                  |
| Live cross-check                     | LGD's real-time portal                                                                                                                                                      | Every build compares its district & mandal counts against the **live** LGD site, so stale data is caught. The result is saved in each `web/data/meta.json`.                                                                                                                                                                                                                  |
| Map shapes                           | [`ramSeraph/indian_admin_boundaries`](https://github.com/ramSeraph/indian_admin_boundaries)                                                                                 | Current (2016/2022) LGD boundary polygons, joined to the village data by LGD code.                                                                                                                                                                                                                                                                                           |
| Pincodes                             | **LGD** `pincode_villages` mapping                                                                                                                                          | Joined to villages by LGD village code (~99.9% coverage).                                                                                                                                                                                                                                                                                                                    |
| Native village names (authoritative) | **LGD** `Village Name (In Local)` column (when available)                                                                                                                   | The state's _own official_ spelling, kept only when genuinely in the state's script. The current data.gov.in LGD feed doesn't include this column, so it contributes nothing today; the path stays first in priority for when a source that publishes it is wired in.                                                                                                        |
| Native names (neural)                | **AI4Bharat IndicXlit**, generated offline                                                                                                                                  | A trained English→Indic model produces the native name for every village/region (`names_translit.json`, `regions_native.json`) — the primary source of native names today. Clearly _approximate_ but markedly better than the rule engine; measured against LGD gold via `enrich_native_names.py --eval`. Committed as plain JSON, so CI and the browser never load PyTorch. |
| Village coordinates                  | [GeoNames](https://www.geonames.org/) (name match, sub-district-validated)                                                                                                  | Best-effort _approximate_ points; only kept when close to the village's mandal/taluk, so coverage is partial (~8–17%).                                                                                                                                                                                                                                                       |
| Nearby civic services                | [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Overpass](https://overpass-api.de/)                                                                           | Live, on-demand lookup of hospitals/offices/police near the selected village (ODbL).                                                                                                                                                                                                                                                                                         |
| Land parcels (cadastre)              | APSAC (AP) / TRACGIS (TG) / KGIS (KA) / TNGIS (TN) / Bhuvan (KL) / MRSAC (MH), **CC0**, via [`ramSeraph/indian_cadastrals`](https://github.com/ramSeraph/indian_cadastrals) | Each state GIS agency's own survey-plot extract — the only open, vectorised, survey-numbered source (the agencies' live servers are token-gated).                                                                                                                                                                                                                            |
| Mandi (APMC) prices                  | **Agmarknet**, Ministry of Agriculture & Farmers Welfare, via the [data.gov.in](https://data.gov.in/) API                                                                   | The government's own daily market-arrival price feed; snapshotted per state weekly by the `mandi-prices` job in `update-data.yml` (prices are ₹/quintal; not every mandi reports every day).                                                                                                                                                                                 |
| Farmer schemes                       | **[myScheme](https://www.myscheme.gov.in/)** (Digital India / NeGD)                                                                                                         | The national scheme-discovery platform's own search API; the state's + Central "Agriculture, Rural & Environment" schemes, snapshotted weekly by the `farmer-schemes` job in `update-data.yml` with names in all eight UI languages. Coverage varies by state — some state agriculture schemes aren't onboarded there yet.                                                   |
| Fertilizer reference prices          | Dept. of Fertilizers notifications (curated)                                                                                                                                | No open live feed exists — iFMS/urvarak.nic.in drops connections and the Soil Health portal blocks automation — so the notified urea MRP / NBS-subsidised DAP price are curated in `config.FARM_INPUTS` per season, with links to the official portals for live stock.                                                                                                       |
| Weather forecast                     | [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)                                                                                                                           | National-weather-model aggregator with an open, keyless, CORS-enabled API — fetched live by the browser, never stored.                                                                                                                                                                                                                                                       |
| Groundwater / soil overlays          | [Bhuvan](https://bhuvan.nrsc.gov.in) (NRSC/ISRO) · [ISRIC SoilGrids](https://soilgrids.org) (CC BY 4.0)                                                                     | Bhuvan's RGNDWM groundwater-prospect maps (1:50K, classified by well depth/yield) and SoilGrids' WRB soil classes, rendered as standard WMS overlays straight from the source servers.                                                                                                                                                                                       |
| Soil profile (per village)           | [ISRIC SoilGrids](https://soilgrids.org) point API (CC BY 4.0)                                                                                                              | The 250 m global model queried live by the browser at the village point (WRB classification + topsoil clay/sand/pH/organic carbon); texture, pH class and the nutrient note are derived client-side by standard agronomic rules and clearly framed as indicative — a Soil Health Card test remains the reference.                                                            |

</details>

> ℹ️ Government data can lag recent changes. For example, the brand-new AP districts
> **Markapuram** and **Polavaram** appear in the lists and search but don't yet have
> published map boundaries. Always confirm anything official on the LGD portal.

## How updates stay safe (the review flow)

New village data never goes straight to the live site. A weekly job fetches it, tests it
and opens a pull request that a person reviews.

<details>
<summary><b>The full review flow</b></summary>

Data is **never pushed straight to `main`.** Instead:

1. **`update-data.yml`** runs on a schedule **weekly** for village data, **monthly**
   for map boundaries (or on demand). When the data changed, it calls
   **`regenerate-native-names.yml`** to add neural transliterations to the same PR and
   starts the follow-up data workflows (boundary tiles, parcel indexes, cadastral
   mirror, OSM names) once each. A transient data.gov.in outage is retried and, worst
   case, skipped cleanly rather than opening an empty/failed PR; if data.gov.in stays
   unreachable for more than 14 days, the run fails so the outage is noticed.
2. It rebuilds the data and runs the **test suite**.
3. It opens a **pull request** whose description is an auto-generated
   [summary of exactly what changed](scraper/changelog.py) (villages added / removed /
   reclassified, with before→after counts).
4. The PR must be **green** (tests pass the `data-validation` check) **and approved**
   by a code owner (and/or GitHub Copilot review) before it can merge.
5. Merging to `main` triggers **`deploy-pages.yml`**, which publishes the new data to
   the live site.

So the commit history doubles as an auditable, reviewed changelog of the data.

> **The deliberate exception regenerable artifacts live on `data/*` branches,
> not in `main`:** machine-regenerated outputs whose "review" would only ever be
> rubber-stamping are published straight to dedicated data branches by their
> workflows, and overlaid back in where they're consumed:
>
> | Branch                | Content                                               | Consumed by                                 |
> | --------------------- | ----------------------------------------------------- | ------------------------------------------- |
> | `data/mandi-prices`   | weekly Agmarknet price snapshots                      | the app, at runtime (raw.githubusercontent) |
> | `data/farmer-schemes` | weekly myScheme farmer-scheme snapshots               | the app, at runtime (raw.githubusercontent) |
> | `data/boundary-tiles` | `tiles/boundaries.pmtiles` + `boundary_bounds.json`   | Pages deploys + release zips (overlay)      |
> | `data/parcels-index`  | per-state `parcels_index.json`, `village_points.json` | Pages deploys + release zips (overlay)      |
> | `data/osm-names`      | `scraper/osm_names.json` (OSM name seeds)             | pipeline runs, at build time (overlay)      |
>
> The **LGD village data itself** (and the neural native names, which the weekly
> pipeline prunes and the tests validate against it) stays on the reviewed-PR
> path above that's the dataset of record that feeds releases.

</details>

<details>
<summary><b>What the tests check</b></summary>

[`scraper/tests/`](scraper/tests/) checks each state's data on every pull request:
internal consistency (every village → a real mandal → a real district), counts that
agree across files, unique codes, the live-LGD verification result, the CSV matching
the JSON, that the map polygons are valid and join to the data, that every UI string
exists in all eight languages, and that each generated `config.js` matches
`scraper/config.py`.

The web app has two more layers in [`tests/`](tests/): `node:test` unit tests for the
template's pure helpers (`npm run test:js`) and Playwright browser tests for the main
path (open a state, search, open a village, keyboard use, load errors and an axe
accessibility scan; `npm run test:e2e`). CI also checks formatting and lint, and that
every `<state>/web/` copy matches `scraper/web_template/`. Run all of it locally with
`npm run check` (plus `npm run test:e2e`). A failure blocks the merge.

</details>

## Hosting (GitHub Pages)

The site is served by **GitHub Pages** via `deploy-pages.yml`. In
**Settings → Pages**, the source is set to **GitHub Actions**. Pushing to `main`
rebuilds and republishes automatically.

## Downloads (GitHub Releases)

<details>
<summary><b>Files in each release, and version numbers</b></summary>

Every time fresh data is merged, a **GitHub Release** is published with downloadable
artifacts (`.github/workflows/release.yml`):

- `<state>_villages.csv` flat village list per state (e.g. `karnataka_villages.csv`),
  including each village's **native-script name** (`Village (Native)`) the official LGD
  spelling where published, else transliteration with a `Native Source` column marking which.
- `<state>_data.zip` the full per-state dataset (JSON + boundary GeoJSON + CSV).
- `village_data_all.zip` everything, all states.

Grab the newest at **[Releases](https://github.com/mchittineni/india-village-finder/releases/latest)**.

Releases are **semantically versioned** (`vMAJOR.MINOR.PATCH`):

- **patch** a data refresh of existing states (automatic).
- **minor** a new state is added to the project (auto-detected).
- **major** only when explicitly requested (`Run workflow → bump: major`).

See **[`CHANGELOG.md`](CHANGELOG.md)** for what changed in each release.

</details>

## Roadmap

See the [roadmap issue](https://github.com/mchittineni/india-village-finder/issues/217) for what is planned and where you can help.

<details>
<summary><b>Highlights</b></summary>

- [ ] **More states** the pipeline is state-code driven, so [adding one](CONTRIBUTING.md) is small.
- [x] **Public read-only API** static JSON for states, districts, sub-districts,
      villages and PIN codes see [`docs/public-api.md`](docs/public-api.md).
- [ ] **Better coordinate coverage** for villages.
- [x] **Native-script names everywhere** authoritative LGD spellings where published, a
      neural model (IndicXlit) for the rest, covering villages _and_ districts/sub-districts/state.
- [x] **Accessibility & ease of use** 44 px touch targets, WCAG AA text contrast,
      keyboard focus ring, reduced motion, translated labels, phone-first layout.
- [x] **Screen-reader & keyboard access to the map** focusable, named region polygons,
      live announcements on navigation and a skip link (the parcel layer is a WebGL
      canvas; its parcel list is the accessible alternative).

Have an idea? [Open a feature request](https://github.com/mchittineni/india-village-finder/issues/new?template=feature_request.yml).

</details>

## Contributing & community

Contributions are welcome a **data correction** needs no coding, and code changes
are encouraged.

- 📖 **[Contributing guide](CONTRIBUTING.md)** dev setup, project layout and the PR flow.
- 🤝 **[Code of Conduct](CODE_OF_CONDUCT.md)** Contributor Covenant 2.1.
- 🔐 **[Security policy](SECURITY.md)** report a vulnerability privately.
- 🗒️ **[Changelog](CHANGELOG.md)** what changed in each release.
- 🐛 **[Open an issue](https://github.com/mchittineni/india-village-finder/issues/new/choose)** bug, feature or data correction.
- 📌 **[Good first issues](https://github.com/mchittineni/india-village-finder/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)** newcomer-friendly.

`main` is protected every change lands through a reviewed, tested pull request.

## Licence

This project is **dual-licensed**, because it combines original code with government
open data:

- **Code** (everything in `scraper/` and the web apps) **MIT License**, see
  [`LICENSE`](LICENSE).
- **Data** (all CSV / JSON / GeoJSON files and release artifacts) **Government Open
  Data License – India (GODL-India)**, see [`DATA_LICENSE.md`](DATA_LICENSE.md). If you
  reuse the data you must keep the attribution to the **Local Government Directory**
  (Ministry of Panchayati Raj, Government of India).

If you use this project in research or a product, please cite it see
[`CITATION.cff`](CITATION.cff).

## Acknowledgements

<details>
<summary><b>The people and projects this is built on</b></summary>

- **[Local Government Directory (LGD)](https://lgdirectory.gov.in)** Ministry of
  Panchayati Raj, Government of India the authoritative registry of administrative areas,
  read via the **[data.gov.in](https://data.gov.in/) open-data API**.
- **[Agmarknet](https://agmarknet.gov.in/)** Ministry of Agriculture & Farmers
  Welfare mandi (APMC market) prices, via the data.gov.in API.
- **[myScheme](https://www.myscheme.gov.in/)** Digital India / NeGD the national
  government-scheme discovery platform, source of the farmer-schemes panel.
- **[@ramSeraph](https://github.com/ramSeraph)** the
  [admin-boundary polygons](https://github.com/ramSeraph/indian_admin_boundaries) and
  [cadastral data](https://github.com/ramSeraph/indian_cadastrals) (APSAC / TRACGIS / TNGIS / Bhuvan /
  KGIS / MRSAC extracts) this project builds on.
- **[GeoNames](https://www.geonames.org/)** populated-place coordinates.
- **[OpenStreetMap](https://www.openstreetmap.org/copyright)** contributors (ODbL),
  the default base map, and queried via the [Overpass API](https://overpass-api.de/)
  for nearby civic services and native place names.
- **[Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9)**
  (Esri, Maxar, Earthstar Geographics) the satellite base map.
- **[Open-Meteo](https://open-meteo.com/)** (CC BY 4.0) village weather forecasts.
- **[Bhuvan](https://bhuvan.nrsc.gov.in)** (NRSC/ISRO) groundwater-prospect map
  overlay; **[ISRIC SoilGrids](https://soilgrids.org)** (CC BY 4.0) soil-class overlay.
- Built with **[Leaflet](https://leafletjs.com)**, **[MapLibre GL](https://maplibre.org)** +
  **[PMTiles](https://protomaps.com/docs/pmtiles)** (cadastre) and **[Fuse.js](https://fusejs.io)**.

</details>

Provided for educational and research use.
