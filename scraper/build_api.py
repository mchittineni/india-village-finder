#!/usr/bin/env python3
"""
build_api.py — generate the static, read-only public JSON API (``/api/v1``).

The API is a tree of small JSON files derived from the committed per-state web
payloads (``<state>/web/data/*.json``). It is rebuilt on every GitHub Pages
deploy (``.github/workflows/deploy-pages.yml``) and never committed, so it is
always exactly as fresh as the live site. GitHub Pages serves it with
``Access-Control-Allow-Origin: *``, so it can be called from any web page.

Layout (relative to ``--out``)::

    index.json                          API root: states, counts, endpoint templates
    states/<slug>.json                  a state and its districts
    districts/<district_code>.json      a district and its sub-districts
    subdistricts/<subdistrict_code>.json a sub-district and its villages
    villages/<village_code>.json        one village, fully resolved
    pincodes/<pin>.json                 every village sharing a PIN code

All codes are LGD (Local Government Directory) codes. See
``docs/public-api.md`` and ``docs/openapi.yaml`` for the contract.

Usage::

    python scraper/build_api.py --out api/v1
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

from config import ROOT, STATES

API_VERSION = "v1"
BASE_URL = "https://mchittineni.github.io/india-village-finder/api/v1"
LICENCE = {
    "name": "Government Open Data License - India (GODL-India)",
    "url": "https://data.gov.in/government-open-data-license-india",
    "details": "https://github.com/mchittineni/india-village-finder/blob/main/DATA_LICENSE.md",
}
ATTRIBUTION = (
    "Contains administrative data from the Local Government Directory (LGD), Ministry of "
    "Panchayati Raj, Government of India, used under the Government Open Data License - "
    "India (GODL-India), accessed via the data.gov.in open-data API."
)
ENDPOINTS = {
    "state": "/states/{slug}.json",
    "district": "/districts/{district_code}.json",
    "subdistrict": "/subdistricts/{subdistrict_code}.json",
    "village": "/villages/{village_code}.json",
    "pincode": "/pincodes/{pin}.json",
}
# villages.json `cat` column: 1 = urban, 0 = rural (see pipeline.py).
CATEGORY = {0: "rural", 1: "urban"}


class ApiBuildError(RuntimeError):
    """Raised when the source data is inconsistent (e.g. duplicate LGD codes)."""


def _read(path: Path, default: Any = None) -> Any:
    """Load a JSON file; return ``default`` when it is missing and a default is given."""
    if not path.exists():
        if default is not None:
            return default
        raise ApiBuildError(f"missing required file: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def _division(code: int) -> str:
    """Local word for a sub-district in a state (``mandal`` or ``taluk``)."""
    return STATES[code].get("division", "subdistrict")


class _Writer:
    """Writes compact JSON files under a root and keeps size/count totals."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.files = 0
        self.bytes = 0

    def write(self, rel: str, doc: Any) -> None:
        """Serialise ``doc`` compactly to ``root/rel``."""
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        data = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        path.write_bytes(data)
        self.files += 1
        self.bytes += len(data)


def load_state(code: int) -> dict[str, Any] | None:
    """Load one state's web payload, or ``None`` if the state has not been built."""
    slug = STATES[code]["slug"]
    data = ROOT / slug / "web" / "data"
    if not (data / "meta.json").exists():
        return None
    return {
        "code": code,
        "slug": slug,
        "regions": _read(data / "regions.json"),
        "native": _read(data / "regions_native.json", {}),
        "villages": _read(data / "villages.json"),
        "meta": _read(data / "meta.json"),
        "coords": _read(data / "coords.json", {}),
        "names": _read(data / "names.json", {}),
        "translit": _read(data / "names_translit.json", {}),
    }


def _native(st: dict[str, Any], vcode: str) -> tuple[str | None, str | None]:
    """Resolve a village's native-script name and where it came from."""
    if st["names"].get(vcode):
        return st["names"][vcode], "authoritative"
    if st["translit"].get(vcode):
        return st["translit"][vcode], "transliterated"
    return None, None


def build(out: Path) -> _Writer:
    """Build the whole API tree into ``out`` (which is wiped first)."""
    if out.exists():
        shutil.rmtree(out)
    w = _Writer(out)
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    seen: dict[str, dict[str, str]] = {"district": {}, "subdistrict": {}, "village": {}}
    pincodes: dict[str, list[dict[str, Any]]] = defaultdict(list)
    index_states = []

    def claim(kind: str, code: int | str, slug: str) -> None:
        key = str(code)
        if key in seen[kind]:
            raise ApiBuildError(f"duplicate {kind} LGD code {key} in {seen[kind][key]} and {slug}")
        seen[kind][key] = slug

    for code in sorted(STATES):
        st = load_state(code)
        if st is None:
            continue
        slug, reg, nat, meta = st["slug"], st["regions"], st["native"], st["meta"]
        nat_d, nat_m = nat.get("districts", {}), nat.get("mandals", {})
        state_ref = {"code": code, "slug": slug, "name": reg["state"]}
        division = _division(code)

        districts = reg["districts"]
        mandals = reg["mandals"]
        mandals_by_d: dict[int, list[dict]] = defaultdict(list)
        for m in mandals:
            mandals_by_d[m["d"]].append(m)

        cols = st["villages"]["columns"]
        ix = {c: cols.index(c) for c in ("name", "mandal", "code", "cat", "pin")}
        villages_by_m: dict[int, list[dict]] = defaultdict(list)

        for row in st["villages"]["rows"]:
            vcode = str(row[ix["code"]])
            claim("village", vcode, slug)
            m = mandals[row[ix["mandal"]]]
            d = districts[m["d"]]
            native, native_source = _native(st, vcode)
            pt = st["coords"].get(vcode)
            pin = row[ix["pin"]] or None
            village = {
                "code": int(vcode),
                "name": row[ix["name"]],
                "native_name": native,
                "native_source": native_source,
                "category": CATEGORY.get(row[ix["cat"]], "rural"),
                "pincode": pin,
                "lat": pt[0] if pt else None,
                "lon": pt[1] if pt else None,
            }
            villages_by_m[m["i"]].append(village)
            sub_ref = {"code": m["c"], "name": m["n"], "type": division}
            dist_ref = {"code": d["c"], "name": d["n"]}
            w.write(
                f"villages/{vcode}.json",
                {
                    **village,
                    "subdistrict": {**sub_ref, "native_name": nat_m.get(str(m["c"]))},
                    "district": {**dist_ref, "native_name": nat_d.get(str(d["c"]))},
                    "state": state_ref,
                    "url": f"{BASE_URL}/villages/{vcode}.json",
                },
            )
            if pin:
                pincodes[pin].append(
                    {
                        "code": int(vcode),
                        "name": row[ix["name"]],
                        "native_name": native,
                        "subdistrict": sub_ref,
                        "district": dist_ref,
                        "state": state_ref,
                    }
                )

        for m in mandals:
            claim("subdistrict", m["c"], slug)
            d = districts[m["d"]]
            vs = villages_by_m.get(m["i"], [])
            w.write(
                f"subdistricts/{m['c']}.json",
                {
                    "code": m["c"],
                    "name": m["n"],
                    "native_name": nat_m.get(str(m["c"])),
                    "type": division,
                    "village_count": len(vs),
                    "district": {
                        "code": d["c"],
                        "name": d["n"],
                        "url": f"{BASE_URL}/districts/{d['c']}.json",
                    },
                    "state": state_ref,
                    "villages": vs,
                },
            )

        district_list = []
        for d in districts:
            claim("district", d["c"], slug)
            subs = [
                {
                    "code": m["c"],
                    "name": m["n"],
                    "native_name": nat_m.get(str(m["c"])),
                    "village_count": len(villages_by_m.get(m["i"], [])),
                    "url": f"{BASE_URL}/subdistricts/{m['c']}.json",
                }
                for m in mandals_by_d.get(d["i"], [])
            ]
            vc = sum(s["village_count"] for s in subs)
            w.write(
                f"districts/{d['c']}.json",
                {
                    "code": d["c"],
                    "name": d["n"],
                    "native_name": nat_d.get(str(d["c"])),
                    "village_count": vc,
                    "subdistrict_type": division,
                    "state": state_ref,
                    "subdistricts": subs,
                },
            )
            district_list.append(
                {
                    "code": d["c"],
                    "name": d["n"],
                    "native_name": nat_d.get(str(d["c"])),
                    "subdistrict_count": len(subs),
                    "village_count": vc,
                    "url": f"{BASE_URL}/districts/{d['c']}.json",
                }
            )

        counts = {
            "districts": len(districts),
            "subdistricts": len(mandals),
            "villages": len(st["villages"]["rows"]),
            "with_pincode": meta.get("counts", {}).get("with_pincode"),
            "with_coords": len(st["coords"]),
        }
        source = {
            "name": meta.get("source"),
            "mirror": meta.get("source_mirror"),
            "date": meta.get("source_date"),
            "generated_at": meta.get("generated_at"),
        }
        w.write(
            f"states/{slug}.json",
            {
                **state_ref,
                "native_name": nat.get("state"),
                "iso": STATES[code].get("iso"),
                "language": STATES[code].get("lang"),
                "subdistrict_type": division,
                "counts": counts,
                "source": source,
                "districts": district_list,
            },
        )
        index_states.append(
            {**state_ref, "counts": counts, "url": f"{BASE_URL}/states/{slug}.json"}
        )

    for pin, vs in pincodes.items():
        w.write(f"pincodes/{pin}.json", {"pincode": pin, "village_count": len(vs), "villages": vs})

    w.write(
        "index.json",
        {
            "api_version": API_VERSION,
            "generated_at": generated_at,
            "base_url": BASE_URL,
            "documentation": (
                "https://github.com/mchittineni/india-village-finder/blob/main/docs/public-api.md"
            ),
            "licence": LICENCE,
            "attribution": ATTRIBUTION,
            "endpoints": {k: BASE_URL + v for k, v in ENDPOINTS.items()},
            "counts": {
                "states": len(index_states),
                "districts": len(seen["district"]),
                "subdistricts": len(seen["subdistrict"]),
                "villages": len(seen["village"]),
                "pincodes": len(pincodes),
            },
            "states": index_states,
        },
    )
    return w


def main(argv: list[str] | None = None) -> int:
    """CLI entry point."""
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--out", type=Path, default=ROOT / "api" / API_VERSION, help="output dir")
    args = ap.parse_args(argv)
    try:
        w = build(args.out)
    except ApiBuildError as exc:
        print(f"build_api: {exc}", file=sys.stderr)
        return 1
    print(f"build_api: wrote {w.files:,} files, {w.bytes / 1e6:.1f} MB -> {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
