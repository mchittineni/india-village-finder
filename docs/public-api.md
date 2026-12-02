# Public API (v1)

A free, read-only JSON API for looking up **states, districts, sub-districts
(mandals / taluks), villages and PIN codes** in the states Village Finder covers.
It is a set of static JSON files on GitHub Pages: no API key, no rate-limit
sign-up, and it can be called from any website.

**Base URL:** `https://mchittineni.github.io/india-village-finder/api/v1`

The full contract is in [`openapi.yaml`](openapi.yaml) (OpenAPI 3.1).

## Endpoints

All codes are **LGD (Local Government Directory) codes**.

| Endpoint                                    | Returns                                                       |
| ------------------------------------------- | ------------------------------------------------------------- |
| `GET /index.json`                           | API root: covered states, counts, licence, endpoint templates |
| `GET /states/{slug}.json`                   | A state (e.g. `andhra_pradesh`) and its districts             |
| `GET /districts/{district_code}.json`       | A district and its sub-districts                              |
| `GET /subdistricts/{subdistrict_code}.json` | A sub-district and every village in it                        |
| `GET /villages/{village_code}.json`         | One village with its sub-district, district and state         |
| `GET /pincodes/{pin}.json`                  | Every village that uses that PIN code (may span states)       |

An unknown code or PIN returns **HTTP 404**.

Each village carries:

- `name`: the canonical English name from LGD.
- `native_name` and `native_source`: the name in the state's script.
  `authoritative` means an official in-script spelling. `transliterated` means it
  was produced by the IndicXlit neural model and is approximate. Both fields are
  `null` when no native name exists.
- `category`: `rural` or `urban`.
- `pincode`: the village's PIN code, or `null`.
- `lat` and `lon`: the village's coordinates, or `null`. Only a minority of
  villages have confidently matched coordinates.

## Examples

```sh
# a village by LGD code
curl -s https://mchittineni.github.io/india-village-finder/api/v1/villages/584792.json

# every village with a PIN code
curl -s https://mchittineni.github.io/india-village-finder/api/v1/pincodes/531024.json
```

```js
const BASE = "https://mchittineni.github.io/india-village-finder/api/v1";

async function villagesForPin(pin) {
  const res = await fetch(`${BASE}/pincodes/${pin}.json`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()).villages;
}
```

## CORS and caching

- **CORS.** GitHub Pages sends `Access-Control-Allow-Origin: *`, so browsers can
  call the API from any origin.
- **Freshness.** The API is rebuilt from the committed data on every site deploy
  (`.github/workflows/deploy-pages.yml`), so it matches the live maps. Data
  refreshes from LGD land weekly through reviewed pull requests. `index.json` →
  `generated_at` and `states/{slug}.json` → `source.date` show how current the
  data is.
- **Caching.** GitHub Pages sets a short `Cache-Control` (about 10 minutes) and
  ETags, so conditional requests are cheap.

## Stability

`v1` is stable. Fields are only ever **added**. Existing fields are never
renamed, removed or retyped within `v1`, so clients should ignore fields they
don't recognise. A breaking change would ship as `/api/v2` alongside `v1`.

LGD codes are stable identifiers. Names can change when LGD corrects them, and a
village can occasionally be merged or split upstream. When that happens its code
appears or disappears in the next refresh.

## Licence and attribution

The data is licensed under the
[Government Open Data License – India (GODL-India)](https://data.gov.in/government-open-data-license-india).
Reuse requires attribution. The required wording is in `index.json` → `attribution`,
with the full text in [`DATA_LICENSE.md`](../DATA_LICENSE.md).

## Building it locally

```sh
python scraper/build_api.py --out api/v1      # ~88k files, ~80 MB
python scripts/serve.py                       # then open /api/v1/index.json
```
