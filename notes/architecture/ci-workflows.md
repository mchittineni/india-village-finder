---
tags: [architecture]
---

# CI workflows

Shared steps live as composites in `.github/actions/` (`setup-pipeline`,
`datagov-fetch` = the exit-75 outage-skip contract, `publish-data-branch`,
`overlay-data-branches`); each workflow keeps only its unique logic.

| Workflow                      | Cadence                                       | Output                                                   |
| ----------------------------- | --------------------------------------------- | -------------------------------------------------------- |
| `update-data.yml`             | weekly unified refresh (+ monthly boundaries) | **reviewed PR** + mandi prices + farmer schemes branches |
| `seed-osm-names.yml`          | dispatched by `update-data` + monthly         | `data/osm-names` branch                                  |
| `build-boundary-tiles.yml`    | dispatched by `update-data` + monthly         | `data/boundary-tiles` branch                             |
| `build-parcels-index.yml`     | dispatched by `update-data` + on demand       | `data/parcels-index` branch (non-destructive per state)  |
| `mirror-cadastrals.yml`       | dispatched by `update-data` + weekly          | PMTiles mirrored to Cloudflare R2                        |
| `regenerate-native-names.yml` | called by `update-data` + on demand           | reviewed PR (IndicXlit neural names; per-state matrix)   |
| `ci.yml`                      | every PR/push                                 | `data-validation`, `lint`, `js-tests`, `e2e` jobs        |
| `labeler.yml`                 | every PR (same-repo branches)                 | path-based labels from `.github/labeler.yml`             |
| `docs.yml`                    | PRs touching docs                             | jsdoc/pdoc build check                                   |
| `release.yml`                 | data merges                                   | versioned GitHub Release (+ data-branch overlays)        |
| `publish-blog.yml`            | release published                             | dev.to blog draft (+ Medium via legacy token)            |
| `deploy-pages.yml`            | pushes to main                                | live site + `/api/v1` (+ data-branch overlays)           |

`ci.yml` jobs: `data-validation` (pytest + transliteration floor), `lint`
(Prettier, Black, ESLint, Ruff), `js-tests` (`node:test` helpers + every
`<state>/web/` copy matches the template) and `e2e` (Playwright + axe in
Chromium; screenshots and traces uploaded on failure).

`update-data.yml` starts the four follow-up workflows with `gh workflow run`
(its `trigger-downstream` job), **only when the refresh found new data**; they
have no `workflow_run` trigger, so each runs once per refresh. Its
`datagov-freshness` job fails when the last data.gov.in snapshot is more than
14 days old, so a long outage can't hide behind clean skips.

Conventions (enforced by review, documented in CONTRIBUTING):

- Third-party actions are **SHA-pinned**; inputs bind via `env:` (never
  interpolated into `run:`).
- Upstream outage = **exit 75** = clean skip with a step-summary note; any
  other non-zero exit stays red. A rotated API key (myScheme) exits 1 on
  purpose; that needs a human.
- The weekly data PR reuses one branch (`data/auto-refresh`) so consecutive
  runs update a single PR in place.
- Heavy per-state work (village refresh, neural names) fans out as a matrix
  leg per state, so the slowest state bounds the wall-clock. The neural-names
  legs also persist three caches between runs (built venv, model weights,
  per-state transliteration results), so a rerun only transliterates
  never-seen names.
- `build-parcels-index.yml` and `mirror-cadastrals.yml` skip the ~1 GB
  per-state download when neither the upstream asset nor our inputs changed
  (`force: true` overrides).
- The labeler runs on `pull_request`, not `pull_request_target` (the latter
  stopped starting here in Dec 2026); fork and Dependabot PRs get a read-only
  token, so they are skipped.
- `seed-osm-names.yml` restores the last published harvest first, and
  `seed_osm_names.py` keeps going when one state's Overpass query fails, so a
  flaky mirror never wipes a state's names; it fails only if every state fails.
