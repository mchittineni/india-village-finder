#!/usr/bin/env python3
"""
pipeline.py — build per-state village datasets + web apps for
Andhra Pradesh and Telangana.

Project layout (shared tooling, self-contained per-state outputs)
-----------------------------------------------------------------
    scraper/                 <- this shared pipeline (one code path, both states)
      lgd_client.py
      pipeline.py
      web_template/          <- single source of truth for the map UI
      .cache/raw/            <- national LGD dump (downloaded once, shared)
    andhra_pradesh/
      data/                  <- AP flat CSV export
      web/                   <- AP map app (generated: template + config + data)
    telangana/
      data/  web/            <- same, for Telangana

Data flow
---------
1. FETCH  the latest LGD (Local Government Directory) village data straight from
   the official Open Government Data platform API (data.gov.in) — no captcha,
   refreshed ~daily; see scraper/lgd_datagov.py. Four CSVs per state land in
   scraper/.cache/raw/ as <kind>.<state code>.<YYYY-MM-DD>.csv.
2. CHECK  every state before writing any: 0 villages, or a drop of more than
   10% against the committed meta.json, stops the run (exit 1) unless --force.
3. For EACH state (Andhra Pradesh = 28, Telangana = 36, ...):
     FILTER  rows to that state.
     VERIFY  district/mandal counts against the LIVE LGD portal (non-fatal).
     EMIT    <state>/web/data/{regions,villages,meta}.json
             <state>/data/<state>_villages.csv
     BUILD   copy web_template into <state>/web/ and write config.js.

Run:  python pipeline.py                  (both states, data.gov.in API)
      python pipeline.py --state ap       (only Andhra Pradesh)
      python pipeline.py --offline        (reuse already-fetched raw CSVs)
      python pipeline.py --no-verify      (skip the live LGD cross-check)
      python pipeline.py --force          (accept a >10% village drop)

A free data.gov.in API key in $DATA_GOV_KEY is required for real runs (the public
sample key caps responses at 10 rows). Register at https://data.gov.in/.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

# pyrefly: ignore [missing-import]
from config import (  # shared per-state registry + name seeds + boundary tiles
    ALIAS,
    BOUNDARY_TILES,
    FARM_INPUTS,
    FARMER_SCHEMES_URL,
    KNOWN_EMPTY_DISTRICTS,
    MANDI_PRICES_URL,
    MAP_OVERLAYS,
    STATES,
    load_code_overrides,
    load_name_seeds,
)

try:
    # pyrefly: ignore [missing-import]
    from lgd_datagov import DataGovUnavailable, fetch_datagov
    from lgd_datagov import source_date as csv_source_date
except ImportError:
    DataGovUnavailable = Exception  # type: ignore
    fetch_datagov = None  # type: ignore
    csv_source_date = None  # type: ignore

HERE = Path(__file__).resolve().parent  # scraper/
ROOT = HERE.parent  # Village Finder/
RAW = HERE / ".cache" / "raw"
TEMPLATE = HERE / "web_template"

# STATES / ALIAS live in scraper/config.py (shared by every tool) and are imported
# above. Add a new state there, not here.

# Unicode block per language script — used to validate that an LGD "local" name is
# actually in the expected script (some states' local column is blank or Latin).
SCRIPT_RANGE = {
    "te": (0x0C00, 0x0C7F),  # Telugu
    "kn": (0x0C80, 0x0CFF),  # Kannada
    "ta": (0x0B80, 0x0BFF),  # Tamil
    "ml": (0x0D00, 0x0D7F),  # Malayalam
    "hi": (0x0900, 0x097F),  # Devanagari
    "mr": (0x0900, 0x097F),  # Marathi (Devanagari)
}


def in_script(s: str, lang: str) -> bool:
    rng = SCRIPT_RANGE.get(lang)
    if not rng or not s:
        return False
    lo, hi = rng
    return any(lo <= ord(c) <= hi for c in s)


def transliterate_batch(lang: str, names: list[str]) -> dict[str, str]:
    """Transliterate English names into `lang`'s script via the web app's engine
    (web_template/i18n.js, through translit_cli.mjs) — one shared implementation.
    Returns {name: native}; empty on any failure (e.g. node unavailable), so the
    caller cleanly falls back to LGD-only native names."""
    names = list(names)
    if not lang or not names or shutil.which("node") is None:
        return {}
    try:
        proc = subprocess.run(
            ["node", str(HERE / "translit_cli.mjs")],
            input=json.dumps({"lang": lang, "names": names}),
            capture_output=True,
            text=True,
            timeout=180,
            check=True,
        )
        out = json.loads(proc.stdout)
        return {n: out[i] for i, n in enumerate(names) if i < len(out)}
    except Exception as e:  # pragma: no cover - environment dependent
        print(
            f"[warn] transliteration unavailable ({type(e).__name__}); "
            f"native CSV names limited to LGD-published ones"
        )
        return {}


csv.field_size_limit(10_000_000)


# ---------------------------------------------------------------------------
# 1. Fetch LGD data (data.gov.in official API — see scraper/lgd_datagov.py)
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# 2. Filter to a single state
# ---------------------------------------------------------------------------
def _col(fieldnames, *needles):
    for n in fieldnames:
        low = n.lower()
        if all(part in low for part in needles):
            return n
    raise KeyError(f"no column matching {needles} in {fieldnames}")


def load_state(paths: dict[str, Path], state_code: int):
    districts, mandals, villages = {}, {}, []

    with open(paths["districts"], newline="", encoding="utf-8") as fh:
        rd = csv.DictReader(fh)
        c_state = _col(rd.fieldnames, "state code")
        c_dcode = _col(rd.fieldnames, "district code")
        c_dname = _col(rd.fieldnames, "district name")
        for row in rd:
            if int(row[c_state]) == state_code:
                code = int(row[c_dcode])
                districts[code] = {"code": code, "name": row[c_dname].strip()}

    with open(paths["subdistricts"], newline="", encoding="utf-8") as fh:
        rd = csv.DictReader(fh)
        c_state = _col(rd.fieldnames, "state code")
        c_dcode = _col(rd.fieldnames, "district code")
        c_scode = _col(rd.fieldnames, "sub-district code")
        c_sname = _col(rd.fieldnames, "sub-district name")
        for row in rd:
            if int(row[c_state]) == state_code:
                code = int(row[c_scode])
                mandals[code] = {
                    "code": code,
                    "name": row[c_sname].strip(),
                    "district_code": int(row[c_dcode]),
                }

    with open(paths["villages"], newline="", encoding="utf-8") as fh:
        rd = csv.DictReader(fh)
        c_state = _col(rd.fieldnames, "state code")
        c_scode = _col(rd.fieldnames, "sub-district code")
        c_vcode = _col(rd.fieldnames, "village code")
        c_vname = _col(rd.fieldnames, "village name", "english")
        # Category / status / local name aren't in the data.gov.in feed (the app
        # no longer shows the rural/urban badge); tolerate their absence.
        try:
            c_cat = _col(rd.fieldnames, "village category")
        except KeyError:
            c_cat = None
        try:
            c_status = _col(rd.fieldnames, "village status")
        except KeyError:
            c_status = None
        try:
            c_vlocal = _col(rd.fieldnames, "village name", "local")
        except KeyError:
            c_vlocal = None
        for row in rd:
            if int(row[c_state]) == state_code:
                villages.append(
                    {
                        "code": int(row[c_vcode]),
                        "name": row[c_vname].strip(),
                        "local": (row[c_vlocal].strip() if c_vlocal else ""),
                        "mandal_code": int(row[c_scode]),
                        "category": (row[c_cat].strip() if c_cat else ""),
                        "status": (row[c_status].strip() if c_status else ""),
                    }
                )

    # village -> pincode (optional LGD mapping; joins by village code)
    pincodes = {}
    if paths.get("pincode_villages"):
        with open(paths["pincode_villages"], newline="", encoding="utf-8") as fh:
            rd = csv.DictReader(fh)
            c_state = _col(rd.fieldnames, "state code")
            c_vcode = _col(rd.fieldnames, "village code")
            c_pin = _col(rd.fieldnames, "pincode")
            for row in rd:
                if int(row[c_state]) == state_code:
                    pin = (row[c_pin] or "").strip()
                    if pin.isdigit():
                        pincodes[int(row[c_vcode])] = pin
    for v in villages:
        v["pincode"] = pincodes.get(v["code"], "")
    return districts, mandals, villages


# ---------------------------------------------------------------------------
# 3. Verify against live LGD (optional, non-fatal)
# ---------------------------------------------------------------------------
def verify_live(state_code, districts, mandals) -> dict:
    result = {"ran": True, "ok": None, "checks": [], "error": None}
    try:
        # pyrefly: ignore [missing-import]
        from lgd_client import LGDClient

        c = LGDClient()
        live = c.districts(state_code)
        # Only explicitly known fully urban districts may be absent from the
        # village feed, and only while LGD lists no sub-districts for them.
        empty = [
            d
            for d in live
            if d["districtCode"] not in districts
            and (state_code, d["districtCode"]) in KNOWN_EMPTY_DISTRICTS
            and c.sub_districts(d["districtCode"]) == []
        ]
        expected = len(live) - len(empty)
        expected_codes = {d["districtCode"] for d in live} - {d["districtCode"] for d in empty}
        ok = expected == len(districts) and expected_codes == set(districts)
        check = {"check": "district count", "live": expected, "dump": len(districts), "pass": ok}
        if empty:
            check["without_villages"] = [d["districtNameEnglish"] for d in empty]
        result["checks"].append(check)
        if live:
            d0 = live[0]
            live_m = len(c.sub_districts(d0["districtCode"]))
            dump_m = sum(1 for m in mandals.values() if m["district_code"] == d0["districtCode"])
            p = live_m == dump_m
            ok = ok and p
            result["checks"].append(
                {
                    "check": f"mandals in {d0['districtNameEnglish']}",
                    "live": live_m,
                    "dump": dump_m,
                    "pass": p,
                }
            )
        result["ok"] = ok
    except Exception as e:
        result["ok"] = None
        result["error"] = f"{type(e).__name__}: {e}"
    return result


# ---------------------------------------------------------------------------
# 4. Emit per-state outputs + build the web app
# ---------------------------------------------------------------------------
def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip().lower()


def _csv_cell(value):
    """Neutralise CSV formula/DDE injection in the released CSVs: spreadsheet apps
    treat a cell starting with = + - @ (or a leading tab/CR) as a formula. Prefix
    such values with a single quote so they render literally. Defence-in-depth —
    the data is government-sourced, but the CSVs are published downloads."""
    s = "" if value is None else str(value)
    if s[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def dump_villages_json(path: Path, doc: dict) -> None:
    """Format villages.json with each row on its own line.
    Valid standard JSON with identical parsed structure, but allows git to track
    village modifications line-by-line rather than rewriting a monolithic 500KB+ line."""
    cols_json = json.dumps(doc["columns"], ensure_ascii=False)
    lines = ['{"columns":' + cols_json + ',"rows":[']
    rows = doc.get("rows", [])
    for i, row in enumerate(rows):
        comma = "," if i < len(rows) - 1 else ""
        row_str = json.dumps(row, ensure_ascii=False, separators=(",", ":"))
        lines.append(f"  {row_str}{comma}")
    lines.append("]}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def dump_compact_dict_json(path: Path, d: dict) -> None:
    """Format dictionary sidecars (names.json, coords.json, etc.) with 1 key-value per line.
    Enables clean, minimal git diffs without multi-megabyte churn."""
    if not d:
        path.write_text("{}\n", encoding="utf-8")
        return
    items = sorted(d.items(), key=lambda kv: (int(kv[0]) if kv[0].isdigit() else kv[0]))
    lines = ["{"]
    for i, (k, v) in enumerate(items):
        comma = "," if i < len(items) - 1 else ""
        k_str = json.dumps(k, ensure_ascii=False)
        v_str = json.dumps(v, ensure_ascii=False, separators=(",", ":"))
        lines.append(f"  {k_str}:{v_str}{comma}")
    lines.append("}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def build_state(state_code, cfg, districts, mandals, villages, source_date, verify):
    state_dir = ROOT / cfg["slug"]
    web = state_dir / "web"
    web_data = web / "data"
    web_data.mkdir(parents=True, exist_ok=True)
    (state_dir / "data").mkdir(parents=True, exist_ok=True)

    d_sorted = sorted(districts.values(), key=lambda d: d["name"])
    d_index = {d["code"]: i for i, d in enumerate(d_sorted)}
    m_sorted = sorted(
        (m for m in mandals.values() if m["district_code"] in d_index),
        key=lambda m: (d_index[m["district_code"]], m["name"]),
    )
    m_index = {m["code"]: i for i, m in enumerate(m_sorted)}

    d_counts = [0] * len(d_sorted)
    m_counts = [0] * len(m_sorted)
    rows, dropped = [], 0
    names_local = {}  # villageCode -> authoritative native name
    state_lang = cfg.get("lang")
    # Human-verified native names keyed by English name (manual overrides > OSM);
    # used to fill authoritative names the source feed doesn't carry in-script.
    seeds = load_name_seeds(state_lang) if state_lang else {}
    # Per-village pins (keyed by LGD code) beat the name-keyed seeds — for fixes
    # that must not propagate to same-named villages.
    code_pins = load_code_overrides(state_lang) if state_lang else {}
    for v in villages:
        mi = m_index.get(v["mandal_code"])
        if mi is None:
            dropped += 1
            continue
        di = d_index[m_sorted[mi]["district_code"]]
        d_counts[di] += 1
        m_counts[mi] += 1
        # Category is unavailable from data.gov.in; default unknown -> 0 (the app
        # no longer renders a rural/urban badge). Still set 1 if explicitly urban.
        cat = 1 if v["category"].lower().startswith("urban") else 0
        rows.append([v["name"], mi, v["code"], cat, v.get("pincode", "")])
        # Authoritative native name, in priority order: the LGD-published local
        # name (only when genuinely in the state's script), else a per-village
        # pin matched by LGD code, else a human-verified seed (override / OSM)
        # matched by English name.
        loc = v.get("local", "")
        pinned = code_pins.get(str(v["code"]), "")
        if loc and in_script(loc, state_lang):
            names_local[str(v["code"])] = loc
        elif pinned and in_script(pinned, state_lang):
            names_local[str(v["code"])] = pinned
        elif seeds:
            seeded = seeds.get(v["name"].strip().lower())
            if seeded and in_script(seeded, state_lang):
                names_local[str(v["code"])] = seeded
    # Compound sort (normalized name, village code) guarantees stable, deterministic ordering
    # across runs, eliminating git churn from duplicate village names.
    rows.sort(key=lambda r: (norm(r[0]), int(r[2])))
    with_pincode = sum(1 for r in rows if r[4])

    # Preserved committed authoritative names are merged with any fresh local names,
    # pins, or seeds from this run so that previously-harvested translations are never lost.
    names_path = web_data / "names.json"
    existing_local = {}
    if names_path.exists():
        try:
            existing_local = json.loads(names_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            existing_local = {}
    effective_local = {**existing_local, **names_local}

    regions = {
        "state": cfg["name"],
        "state_code": state_code,
        "districts": [
            {"i": i, "n": d["name"], "c": d["code"], "vc": d_counts[i]}
            for i, d in enumerate(d_sorted)
        ],
        "mandals": [
            {
                "i": i,
                "n": m["name"],
                "c": m["code"],
                "d": d_index[m["district_code"]],
                "vc": m_counts[i],
            }
            for i, m in enumerate(m_sorted)
        ],
    }
    villages_doc = {"columns": ["name", "mandal", "code", "cat", "pin"], "rows": rows}
    meta = {
        "state": cfg["name"],
        "state_code": state_code,
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "Local Government Directory (lgdirectory.gov.in), Ministry of Panchayati Raj, Govt. of India",
        "source_mirror": "data.gov.in (Open Government Data platform, LGD API)",
        "source_date": source_date,
        "counts": {
            "districts": len(d_sorted),
            "mandals": len(m_sorted),
            "villages": len(rows),
            "with_pincode": with_pincode,
            "with_local_names": len(effective_local),
        },
        "native_lang": state_lang,
        "dropped_villages_without_mandal": dropped,
        "verification": verify,
    }

    (web_data / "regions.json").write_text(
        json.dumps(regions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    dump_villages_json(web_data / "villages.json", villages_doc)
    if effective_local != existing_local or not names_path.exists():
        dump_compact_dict_json(names_path, effective_local)
    (web_data / "meta.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    # flat CSV export. Every village gets a name in the state's script: the
    # authoritative LGD spelling where published, else a best-effort
    # transliteration (same engine as the UI). "Native Source" records which.
    writable = [v for v in villages if m_index.get(v["mandal_code"]) is not None]
    needs_translit = sorted(
        {v["name"] for v in writable if not in_script(v.get("local", ""), state_lang)}
    )
    translit = transliterate_batch(state_lang, needs_translit)
    # Prefer the committed NEURAL native names (web/data/names_translit.json, produced
    # offline by enrich_native_names.py) over the rule engine, so the CSV agrees with
    # the map. Absent file → rule engine only. Reading a plain JSON keeps this build
    # (and CI) free of the heavy IndicXlit dependency.
    neural_native = {}
    nt_path = web_data / "names_translit.json"
    nt_master_path = state_dir / "data" / "names_translit_master.json"
    if nt_master_path.exists():
        try:
            neural_native.update(json.loads(nt_master_path.read_text(encoding="utf-8")))
        except Exception:
            pass
    if nt_path.exists():
        try:
            neural_native.update(json.loads(nt_path.read_text(encoding="utf-8")))
        except Exception:
            pass

    # The neural/region native-name and precise-coordinate sidecars are
    # produced by their own slower cadences (weekly IndicXlit workflow,
    # monthly enrich_coords run) and committed. We maintain a master store in
    # <state>/data/*_master.json so temporary omissions or renumbering waves
    # do not permanently discard expensive enrichments, while emitting pruned
    # versions to web/data/ to satisfy structural validation tests.
    valid_codes = {str(v["code"]) for v in writable}
    pruned = {
        code: name
        for code, name in neural_native.items()
        if code in valid_codes and code not in effective_local
    }
    if neural_native:
        dump_compact_dict_json(nt_master_path, neural_native)
    if nt_path.exists() or pruned:
        if nt_path.exists() and pruned != neural_native:
            pruned_count = len(neural_native) - len(pruned)
            if pruned_count > 0:
                print(f"[{cfg['slug']}] pruned {pruned_count} unmapped neural native names for web")
        dump_compact_dict_json(nt_path, pruned)
        neural_native = pruned

    rn_path = web_data / "regions_native.json"
    if rn_path.exists():
        try:
            rn = json.loads(rn_path.read_text(encoding="utf-8"))
        except Exception:
            rn = None
        if rn:
            rn_dropped = 0
            for tier in ("districts", "mandals"):
                valid = {str(r["c"]) for r in regions.get(tier, [])}
                tier_map = rn.get(tier) or {}
                keep = {c: n for c, n in tier_map.items() if c in valid}
                rn_dropped += len(tier_map) - len(keep)
                rn[tier] = keep
            if rn_dropped:
                print(f"[{cfg['slug']}] pruned {rn_dropped} stale native region names")
            rn_path.write_text(
                json.dumps(rn, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
            )

    coords_path = web_data / "coords.json"
    coords_master_path = state_dir / "data" / "coords_master.json"
    coords = {}
    if coords_master_path.exists():
        try:
            coords.update(json.loads(coords_master_path.read_text(encoding="utf-8")))
        except Exception:
            pass
    if coords_path.exists():
        try:
            coords.update(json.loads(coords_path.read_text(encoding="utf-8")))
        except Exception:
            pass
    if coords:
        dump_compact_dict_json(coords_master_path, coords)
        keep = {c: ll for c, ll in coords.items() if c in valid_codes}
        if len(coords) != len(keep):
            print(
                f"[{cfg['slug']}] pruned {len(coords) - len(keep)} unmapped precise coords for web"
            )
        dump_compact_dict_json(coords_path, keep)

    with open(
        state_dir / "data" / f"{cfg['slug']}_villages.csv", "w", newline="", encoding="utf-8"
    ) as fh:
        w = csv.writer(fh)
        w.writerow(
            [
                "State",
                "District",
                "District Code",
                "Mandal",
                "Mandal Code",
                "Village",
                "Village (Native)",
                "Native Source",
                "Village Code",
                "Pincode",
                "Category",
                "Status",
            ]
        )
        for v in sorted(writable, key=lambda x: (norm(x["name"]), int(x["code"]))):
            m = m_sorted[m_index[v["mandal_code"]]]
            d = districts[m["district_code"]]
            # Native name priority: this run's LGD local name → the authoritative
            # names.json entry (preserved/seeded from override/OSM) → neural → rule
            # engine. Keeps the CSV consistent with the map's names.json.
            localnow = v.get("local", "")
            auth = effective_local.get(str(v["code"]), "")
            if localnow and in_script(localnow, state_lang):
                native, source = localnow, "LGD"
            elif auth and in_script(auth, state_lang):
                native, source = auth, "authoritative"
            else:
                native = neural_native.get(str(v["code"])) or translit.get(v["name"], "")
                source = "transliterated" if native else ""
            w.writerow(
                [
                    _csv_cell(x)
                    for x in (
                        cfg["name"],
                        d["name"],
                        d["code"],
                        m["name"],
                        m["code"],
                        v["name"],
                        native,
                        source,
                        v["code"],
                        v.get("pincode", ""),
                        v["category"],
                        v["status"],
                    )
                ]
            )

    _build_web(state_code, cfg, web)
    return meta


def _build_web(state_code, cfg, web: Path):
    # copy the single-source template files
    for fname in (
        "index.html",
        "styles.css",
        "csv.js",
        "app.js",
        "i18n.js",
        "lookup.js",
        "nearby.js",
        "weather.js",
        "mandi.js",
        "schemes.js",
        "soil.js",
    ):
        src = TEMPLATE / fname
        if src.exists():
            shutil.copyfile(src, web / fname)
    (web / "config.js").write_text(render_web_config(state_code, cfg), encoding="utf-8")


def render_web_config(state_code, cfg) -> str:
    """Return the `config.js` text for one state app.

    It is built from scraper/config.py alone. The data date and counts live in
    `web/data/meta.json`, so this file changes only when the config changes
    (a CI test rebuilds it and compares).
    """
    siblings = [
        {"name": c["name"], "slug": c["slug"], "url": f"../../{c['slug']}/web/index.html"}
        for sc, c in STATES.items()
        if sc != state_code
    ]
    config = {
        "state": cfg["name"],
        "stateCode": state_code,
        "slug": cfg["slug"],
        "accent": cfg["accent"],
        "accentSoft": cfg["accentSoft"],
        "division": cfg.get("division", "mandal"),
        "nativeLang": cfg.get("lang"),
        "cadastre": cfg.get("cadastre"),  # None for states without a parcel layer
        # Agmarknet mandi-price snapshot for the prices panel (published to a
        # data branch by update-data.yml's mandi-prices job, served with CORS).
        "mandi": {"url": MANDI_PRICES_URL.format(slug=cfg["slug"])},
        # Weekly myScheme snapshot of farmer schemes (data/farmer-schemes
        # branch) + the curated farm-inputs reference (see config.FARM_INPUTS).
        "schemes": {"url": FARMER_SCHEMES_URL.format(slug=cfg["slug"])},
        "farm": FARM_INPUTS,
        # Optional WMS overlays (groundwater/soil), shared across states.
        "overlays": MAP_OVERLAYS,
        # Vector-tile boundaries (shared archive, see config.BOUNDARY_TILES).
        # None while disabled -> the app keeps its GeoJSON boundary path.
        "boundaryTiles": (
            {k: v for k, v in BOUNDARY_TILES.items() if k != "enabled"}
            if BOUNDARY_TILES.get("enabled")
            else None
        ),
        "siblings": siblings,
        "source": {
            "name": "Local Government Directory (LGD)",
            "url": "https://lgdirectory.gov.in",
            "mirror": "https://data.gov.in/ (Open Government Data platform)",
        },
    }
    return (
        "/* generated by scraper/pipeline.py - do not edit */\n"
        "window.VF_CONFIG = " + json.dumps(config, ensure_ascii=False, indent=2) + ";\n"
    )


# ---------------------------------------------------------------------------
# Refuse to publish a state that shrank suspiciously
# ---------------------------------------------------------------------------
# LGD does renumber and drop villages in waves (13Jul2026: ~1,600 net changes
# across four states, a few % per state), so a small drop is normal. A large
# one almost always means a bad fetch or a wrong cache file.
MAX_VILLAGE_DROP = 0.10


def committed_village_count(cfg) -> int | None:
    """Village count in the state's committed ``web/data/meta.json``, or None
    when there is no usable previous build."""
    meta_path = ROOT / cfg["slug"] / "web" / "data" / "meta.json"
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        return int(meta["counts"]["villages"])
    except (OSError, ValueError, KeyError, TypeError):
        return None


def check_village_count(cfg, new: int, old: int | None, force: bool = False) -> str | None:
    """Return why this state must not be written, or None when it looks safe.

    Zero villages is always refused. A drop of more than ``MAX_VILLAGE_DROP``
    against the committed build is refused unless ``force`` is set (for a
    real, confirmed change upstream)."""
    if new == 0:
        return f"{cfg['name']}: the source has 0 villages; refusing to overwrite the data"
    if old and not force and new < old * (1 - MAX_VILLAGE_DROP):
        return (
            f"{cfg['name']}: {new:,} villages vs {old:,} committed "
            f"(-{(old - new) / old:.0%}, limit {MAX_VILLAGE_DROP:.0%}); "
            "if the drop is real, re-run with --force"
        )
    return None


# ---------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(
        description="Build AP/Telangana/Karnataka/Tamil Nadu/Kerala/Maharashtra village datasets + web apps"
    )
    ap.add_argument("--state", choices=["ap", "tg", "ka", "tn", "kl", "mh", "both"], default="both")
    ap.add_argument("--offline", action="store_true", help="reuse already-extracted raw CSVs")
    ap.add_argument("--no-verify", action="store_true", help="skip live LGD cross-check")
    ap.add_argument(
        "--force",
        action="store_true",
        help=f"write a state even if it lost more than {MAX_VILLAGE_DROP:.0%}% of its villages",
    )
    args = ap.parse_args()

    targets = list(STATES) if args.state == "both" else [ALIAS[args.state]]
    if fetch_datagov is None:
        raise SystemExit(
            "The 'requests' package is required to run the pipeline.\n"
            "Install dependencies: pip install -r scraper/requirements.txt"
        )
    try:
        paths = fetch_datagov(targets, RAW, args.offline)
    except DataGovUnavailable as e:
        # Transient upstream outage — exit EX_TEMPFAIL (75) so the scheduled
        # workflow can treat it as a skip (no data written, no PR) rather than a
        # hard failure. A genuine bug would exit 1 as usual.
        print(f"[skip] {e}")
        sys.exit(75)
    except RuntimeError as e:
        # No cache for a state, an empty answer, or an incomplete fetch: never
        # build from it, and fail loudly (exit 1) so a person looks.
        sys.exit(f"[abort] nothing was written: {e}")

    # Load and check every state before writing any, so a bad state never
    # leaves the others half-built.
    loaded, problems = {}, []
    for sc in targets:
        cfg = STATES[sc]
        districts, mandals, villages = load_state(paths[sc], sc)
        print(
            f"[filter] {cfg['slug']}: districts={len(districts)} "
            f"mandals={len(mandals)} villages={len(villages)}"
        )
        problem = check_village_count(
            cfg, len(villages), committed_village_count(cfg), force=args.force
        )
        if problem:
            problems.append(problem)
        loaded[sc] = (districts, mandals, villages)
    if problems:
        for p in problems:
            print(f"::error::{p}")
        sys.exit("[abort] nothing was written: " + "; ".join(problems))

    for sc in targets:
        cfg = STATES[sc]
        districts, mandals, villages = loaded[sc]
        print(f"\n=== {cfg['name']} (state {sc}) ===")

        verify = {"ran": False, "ok": None, "checks": [], "error": "skipped"}
        if not args.no_verify:
            print("[verify] cross-checking against live LGD portal ...")
            verify = verify_live(sc, districts, mandals)
            for c in verify["checks"]:
                print(
                    f"    {c['check']}: live={c['live']} dump={c['dump']} "
                    f"{'OK' if c['pass'] else 'MISMATCH'}"
                )
            if verify["error"]:
                print(f"    (verification skipped: {verify['error']})")

        meta = build_state(
            sc, cfg, districts, mandals, villages, csv_source_date(paths[sc]), verify
        )
        print(
            f"[done] {cfg['slug']}/  ->  {meta['counts']['villages']} villages, "
            f"{meta['counts']['districts']} districts, {meta['counts']['mandals']} mandals"
        )


if __name__ == "__main__":
    main()
