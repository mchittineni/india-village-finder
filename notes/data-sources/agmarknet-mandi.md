---
tags: [source]
verified: 2026-07-13
---

# Agmarknet mandi prices (data.gov.in)

- Resource: **"Current Daily Price of Various Commodities from Various Markets
  (Mandi)"**, id `9ef84268-d588-465a-a308-a864a43d0070` a rolling snapshot
  refreshed through the IST trading day (fetch at ~16:20 IST catches most).
- Same `DATA_GOV_KEY` + custom-UA plumbing as [[lgd-datagov]].
- **`filters[state]` is a loose text match**: "Andhra Pradesh" also returned
  Uttar / Madhya / Himachal Pradesh rows (83% of the AP snapshot, #106).
  `fetch_mandi_prices.py` keeps only records whose own `state` matches
  (case/space-insensitive) and pages by records received, not rows kept.
- Volume: ~1.5–7k rows/state/day (TN heaviest); ₹/quintal; not every mandi
  reports every day.
- Published weekly (the `mandi-prices` job of `update-data.yml`) to
  `data/mandi-prices` (flat, force-pushed) →
  fetched by the app at runtime ([[data-branches]]).
- Staleness is surfaced twice: the app's mandi panel shows an "out of date"
  banner when the snapshot is more than 2 days old, and the
  `datagov-freshness` job of `update-data.yml` goes red when the snapshot's
  `updated` stamp is more than 14 days old (data.gov.in has been down too
  long; the village data shares the host, so it is stale too).
- **District names differ from LGD** ("Chittor" vs "Chittoor",
  "Dr.B.R.A.Konaseema" vs "Dr. B.R. Ambedkar Konaseema") `mandi.js`
  `matchDistrict()` scores common-prefix + shared ≥5-char tokens, threshold 5.
