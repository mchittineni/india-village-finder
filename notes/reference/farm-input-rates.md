---
tags: [reference]
season: Rabi 2026-27
valid-until: 2027-03-31
update-cadence: each NBS cabinet notification (≈ Apr & Oct)
---

# Notified fertilizer rates Rabi 2026-27 (Oct 2026 – Mar 2027)

Shown in the app's farm-inputs block (`config.FARM_INPUTS`). **Update this
note and the config together** when the Cabinet notifies new NBS rates, and
move `valid_until` to the new season's end.
`scraper/tests/test_farm_inputs.py` warns once `valid_until` has passed and
fails 30 days later, so a missed season can't linger.

| Item               | Value                                    | Basis                                                         |
| ------------------ | ---------------------------------------- | ------------------------------------------------------------- |
| Urea MRP           | **₹266.50 / 45 kg bag**                  | statutory, government-fixed (excl. taxes/charges)             |
| DAP                | **₹1,350 / 50 kg bag**                   | fixed by the Rabi 2026-27 special provisions for DAP          |
| NBS per-kg subsidy | N ₹94.21 · P ₹66.11 · K ₹2.38 · S ₹10.42 | Rabi 2026-27, approved 11 Nov 2026 (₹62,370.02 cr, tentative) |
| Validity           | **1 Oct 2026 – 31 Mar 2027**             | as notified                                                   |
| Balanced-use guide | **N-P-K 4:2:1**                          | all-India ideal consumption ratio (static guideline)          |

Notes:

- The Rabi 2026-27 outlay is over 64% higher than Rabi 2025-26
  (₹37,952.29 cr).
- The release does not mention urea; ₹266.50 is the standing statutory MRP
  (check the Dept. of Fertilizers notification when updating).
- Other P&K products (MOP, NPKS complexes) are market-determined under NBS
  we deliberately don't publish numbers for them.
- Sources: PIB backgrounder "Nutrient-Based Subsidy Rates for Rabi 2026-27"
  (12 Nov 2026,
  <https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/nov/doc_10460_20261112_19092801.pdf>)
  and the cabinet release
  <https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2334972>; urea MRP per
  Dept. of Fertilizers notifications.
- Previous season (Kharif 2026, Apr–Sep 2026): N ₹47.32 · P ₹52.76 · K ₹2.38
  · S ₹3.16 (₹41,533.81 cr).

Related: [[2026-07-13-curated-farm-inputs]]
