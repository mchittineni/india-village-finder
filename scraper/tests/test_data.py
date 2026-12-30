"""
Data-validity tests for the Andhra Pradesh + Telangana village datasets.

These run in CI on every pull request (and on push to main) to verify both the
existing committed data and the newly built data in a refresh PR. A failure
blocks the merge.

For each state we check the per-state web payload:
    <state>/web/data/regions.json     districts + mandals (+ counts) for the map
    <state>/web/data/villages.json    columnar village list
    <state>/web/data/meta.json        provenance + counts
    <state>/web/data/districts.geojson, mandals.geojson  map polygons
    <state>/data/<state>_villages.csv flat export
"""

import csv
import io
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent.parent

# (slug, expected LGD state code, display name, sane village range)
STATES = [
    ("andhra_pradesh", 28, "Andhra Pradesh", (10_000, 30_000)),
    ("telangana", 36, "Telangana", (5_000, 20_000)),
    ("karnataka", 29, "Karnataka", (20_000, 45_000)),
    ("tamil_nadu", 33, "Tamil Nadu", (10_000, 25_000)),
    # Kerala's revenue villages are few and large — ~1.4k, not tens of thousands.
    ("kerala", 32, "Kerala", (1_000, 3_000)),
    ("maharashtra", 27, "Maharashtra", (35_000, 50_000)),
]
# The covered states lie roughly within this lon/lat box (generous margin).
# Maharashtra reaches ~72.6 E and ~22.1 N, and Tamil Nadu/Kerala reach
# Kanyakumari (~8 N), so the box is wider/taller than AP/TG alone.
BBOX = (72.5, 7.5, 86.5, 22.5)  # min_lon, min_lat, max_lon, max_lat
GEO_COVERAGE_MIN = 0.80  # >=80% of regions should have a matching polygon

# Unicode block per language script, for validating native-script output.
SCRIPT_RANGES = {
    "te": (0x0C00, 0x0C7F),
    "kn": (0x0C80, 0x0CFF),
    "ta": (0x0B80, 0x0BFF),
    "ml": (0x0D00, 0x0D7F),
    "hi": (0x0900, 0x097F),
    "mr": (0x0900, 0x097F),
}


def load(slug, name):
    return json.loads((ROOT / slug / "web" / "data" / name).read_text(encoding="utf-8"))


@pytest.fixture(scope="module", params=STATES, ids=[s[0] for s in STATES])
def state(request):
    slug, code, name, vrange = request.param
    return {
        "slug": slug,
        "code": code,
        "name": name,
        "vrange": vrange,
        "regions": load(slug, "regions.json"),
        "villages": load(slug, "villages.json"),
        "meta": load(slug, "meta.json"),
    }


# --------------------------------------------------------------------------- #
# regions.json
# --------------------------------------------------------------------------- #
def test_regions_header(state):
    r = state["regions"]
    assert r["state"] == state["name"]
    assert r["state_code"] == state["code"]
    assert r["districts"] and r["mandals"]


def test_district_indices_and_codes_unique(state):
    ds = state["regions"]["districts"]
    assert [d["i"] for d in ds] == list(range(len(ds))), "district indices must be 0..n-1 in order"
    codes = [d["c"] for d in ds]
    assert len(set(codes)) == len(codes), "duplicate district codes"
    assert all(d["n"].strip() for d in ds), "empty district name"


def test_mandal_indices_codes_and_parents(state):
    r = state["regions"]
    ms = r["mandals"]
    n_d = len(r["districts"])
    assert [m["i"] for m in ms] == list(range(len(ms))), "mandal indices must be 0..n-1 in order"
    codes = [m["c"] for m in ms]
    assert len(set(codes)) == len(codes), "duplicate mandal codes"
    assert all(0 <= m["d"] < n_d for m in ms), "mandal points to invalid district index"
    assert all(m["n"].strip() for m in ms), "empty mandal name"


def test_counts_are_internally_consistent(state):
    r = state["regions"]
    n_villages = len(state["villages"]["rows"])
    assert sum(d["vc"] for d in r["districts"]) == n_villages
    assert sum(m["vc"] for m in r["mandals"]) == n_villages
    # each district's count equals the sum of its mandals' counts
    by_d = {}
    for m in r["mandals"]:
        by_d[m["d"]] = by_d.get(m["d"], 0) + m["vc"]
    for d in r["districts"]:
        assert by_d.get(d["i"], 0) == d["vc"], f"district {d['n']} count mismatch"


# --------------------------------------------------------------------------- #
# villages.json
# --------------------------------------------------------------------------- #
def test_village_rows_structure(state):
    v = state["villages"]
    assert v["columns"] == ["name", "mandal", "code", "cat", "pin"]
    n_m = len(state["regions"]["mandals"])
    codes = set()
    for row in v["rows"]:
        assert len(row) == 5
        name, mi, code, cat, pin = row
        assert isinstance(name, str) and name.strip()
        assert 0 <= mi < n_m, "village references invalid mandal index"
        assert cat in (0, 1)
        assert pin == "" or (
            isinstance(pin, str) and pin.isdigit() and len(pin) == 6
        ), f"bad pincode {pin!r}"
        codes.add(code)
    assert len(codes) == len(v["rows"]), "duplicate village codes"


def test_pincode_coverage(state):
    v = state["villages"]
    with_pin = sum(1 for r in v["rows"] if r[4])
    frac = with_pin / len(v["rows"])
    assert frac >= 0.95, f"only {frac:.1%} of villages have a pincode"
    assert state["meta"]["counts"].get("with_pincode") == with_pin


def test_coords_valid(state):
    """coords.json (precise village coordinates) is optional, but if present it must
    be well-formed and inside the AP/TG bounding box, keyed by real village codes."""
    path = ROOT / state["slug"] / "web" / "data" / "coords.json"
    if not path.exists():
        return
    coords = json.loads(path.read_text(encoding="utf-8"))
    village_codes = {str(r[2]) for r in state["villages"]["rows"]}
    min_lon, min_lat, max_lon, max_lat = BBOX
    for code, ll in coords.items():
        assert code in village_codes, f"coords for unknown village {code}"
        assert isinstance(ll, list) and len(ll) == 2
        lat, lng = ll
        assert (
            min_lat <= lat <= max_lat and min_lon <= lng <= max_lon
        ), f"coord {ll} outside AP/TG bbox"
    if "with_coords" in state["meta"]["counts"]:
        assert state["meta"]["counts"]["with_coords"] == len(coords)


def test_village_count_in_range(state):
    lo, hi = state["vrange"]
    n = len(state["villages"]["rows"])
    assert lo <= n <= hi, f"{state['slug']} has {n} villages, outside sane range {state['vrange']}"


# --------------------------------------------------------------------------- #
# meta.json
# --------------------------------------------------------------------------- #
def test_meta_matches_regions(state):
    m = state["meta"]
    r = state["regions"]
    assert m["state_code"] == state["code"]
    assert m["counts"]["districts"] == len(r["districts"])
    assert m["counts"]["mandals"] == len(r["mandals"])
    assert m["counts"]["villages"] == len(state["villages"]["rows"])
    assert m.get("source_date")


def test_meta_verification_present(state):
    """If the live LGD cross-check ran, it must not have failed."""
    v = state["meta"].get("verification", {})
    # ok == False means a real mismatch; None means it couldn't run (network) — allowed.
    assert v.get("ok") in (True, None), f"live LGD verification failed: {v.get('checks')}"


# --------------------------------------------------------------------------- #
# CSV export
# --------------------------------------------------------------------------- #
def test_csv_matches_villages(state):
    path = ROOT / state["slug"] / "data" / f"{state['slug']}_villages.csv"
    rows = list(csv.DictReader(io.StringIO(path.read_text(encoding="utf-8"))))
    assert len(rows) == len(state["villages"]["rows"]), "CSV row count != villages.json"
    expected_cols = {
        "State",
        "District",
        "District Code",
        "Mandal",
        "Mandal Code",
        "Village",
        "Village (Native)",
        "Native Source",
        "Village Code",
        "Category",
        "Status",
    }
    assert expected_cols.issubset(rows[0].keys())
    assert all(r["State"] == state["name"] for r in rows)
    csv_codes = {int(r["Village Code"]) for r in rows}
    json_codes = {row[2] for row in state["villages"]["rows"]}
    assert csv_codes == json_codes, "village codes differ between CSV and JSON"


def test_csv_native_names_populated(state):
    """Every village should carry a native-script name (authoritative or
    transliterated), tagged with its source."""
    path = ROOT / state["slug"] / "data" / f"{state['slug']}_villages.csv"
    rows = list(csv.DictReader(io.StringIO(path.read_text(encoding="utf-8"))))
    filled = sum(1 for r in rows if r["Village (Native)"].strip())
    assert filled / len(rows) >= 0.95, f"{state['slug']}: only {filled}/{len(rows)} native names"
    assert all(r["Native Source"] in ("LGD", "authoritative", "transliterated", "") for r in rows)
    # a native name must declare its source, and vice versa
    assert all(
        bool(r["Village (Native)"].strip()) == bool(r["Native Source"].strip()) for r in rows
    )


def test_neural_native_names(state):
    """The optional neural layer (names_translit.json, IndicXlit) must key real
    villages that LACK an authoritative LGD name, with values genuinely in the
    state's script — it never overrides or duplicates the authoritative names.json."""
    base = ROOT / state["slug"] / "web" / "data"
    path = base / "names_translit.json"
    if not path.exists():
        return
    nt = json.loads(path.read_text(encoding="utf-8"))
    if not nt:
        return
    names_path = base / "names.json"
    auth = json.loads(names_path.read_text(encoding="utf-8")) if names_path.exists() else {}
    village_codes = {str(r[2]) for r in state["villages"]["rows"]}
    lang = state["meta"].get("native_lang")
    lo, hi = SCRIPT_RANGES[lang]
    for code, native in nt.items():
        assert code in village_codes, f"neural name for unknown village {code}"
        assert code not in auth, f"neural name overlaps authoritative for {code}"
        assert native.strip(), f"empty neural name for {code}"
        assert any(
            lo <= ord(c) <= hi for c in native
        ), f"neural name {native!r} ({code}) not in {lang} script"


def test_region_native_names(state):
    """The optional region layer (regions_native.json) carries native district/mandal
    names (+ the state name). Coverage may be partial, but every entry present must key
    a real district/mandal and be in the state's script."""
    path = ROOT / state["slug"] / "web" / "data" / "regions_native.json"
    if not path.exists():
        return
    rn = json.loads(path.read_text(encoding="utf-8"))
    lang = state["meta"].get("native_lang")
    lo, hi = SCRIPT_RANGES[lang]

    def in_script(s):
        return any(lo <= ord(c) <= hi for c in s)

    if rn.get("state"):
        assert in_script(rn["state"]), f"state name {rn['state']!r} not in {lang} script"
    for tier in ("districts", "mandals"):
        valid = {str(r["c"]) for r in state["regions"][tier]}
        for code, native in rn.get(tier, {}).items():
            assert code in valid, f"{tier} native for unknown code {code}"
            assert native.strip() and in_script(
                native
            ), f"{tier} native {native!r} ({code}) not in {lang} script"


# --------------------------------------------------------------------------- #
# GeoJSON boundaries
# --------------------------------------------------------------------------- #
def _geo(slug, name):
    return json.loads((ROOT / slug / "web" / "data" / name).read_text(encoding="utf-8"))


def _coords_in_bbox(geom):
    min_lon, min_lat, max_lon, max_lat = BBOX

    def walk(c):
        if isinstance(c[0], (int, float)):
            lon, lat = c[0], c[1]
            return min_lon <= lon <= max_lon and min_lat <= lat <= max_lat
        return all(walk(x) for x in c)

    return walk(geom["coordinates"])


def test_district_geojson_valid_and_joins(state):
    gj = _geo(state["slug"], "districts.geojson")
    assert gj["type"] == "FeatureCollection" and gj["features"]
    region_codes = {d["c"] for d in state["regions"]["districts"]}
    poly_codes = set()
    for f in gj["features"]:
        p = f["properties"]
        assert (
            isinstance(p.get("c"), int) and p["c"] > 0 and p.get("n")
        ), "missing/invalid polygon code"
        assert f["geometry"]["type"] in ("Polygon", "MultiPolygon")
        assert _coords_in_bbox(f["geometry"]), "district polygon outside AP/TG bbox"
        poly_codes.add(p["c"])
    # most districts should have a polygon ...
    coverage = len(poly_codes & region_codes) / len(region_codes)
    assert coverage >= GEO_COVERAGE_MIN, f"only {coverage:.0%} of districts have polygons"
    # ... and almost every polygon should map to a current district (a few may be
    # legitimately stale after a reorganisation, but not a wholesale mismatch).
    joinable = len(poly_codes & region_codes) / len(poly_codes)
    assert joinable >= 0.90, f"only {joinable:.0%} of district polygons join to current data"


def test_mandal_geojson_valid_and_joins(state):
    gj = _geo(state["slug"], "mandals.geojson")
    assert gj["type"] == "FeatureCollection" and gj["features"]
    region_codes = {m["c"] for m in state["regions"]["mandals"]}
    poly_codes = set()
    for f in gj["features"]:
        p = f["properties"]
        assert (
            isinstance(p.get("c"), int) and p["c"] > 0 and p.get("n")
        ), "missing/invalid polygon code"
        assert f["geometry"]["type"] in ("Polygon", "MultiPolygon")
        poly_codes.add(p["c"])
    coverage = len(poly_codes & region_codes) / len(region_codes)
    assert coverage >= GEO_COVERAGE_MIN, f"only {coverage:.0%} of mandals have polygons"
    joinable = len(poly_codes & region_codes) / len(poly_codes)
    assert joinable >= 0.90, f"only {joinable:.0%} of mandal polygons join to current data"


# --------------------------------------------------------------------------- #
# cadastre config (per-state land-parcel layer)
# --------------------------------------------------------------------------- #
def _web_config(slug):
    """Parse the VF_CONFIG object out of a state's generated web/config.js."""
    txt = (ROOT / slug / "web" / "config.js").read_text(encoding="utf-8")
    body = txt[txt.index("= ") + 2 : txt.rindex(";")]
    return json.loads(body)


def test_cadastre_config_shape(state):
    """If a state ships a cadastre layer, its config.js block must be usable: a
    public range-request URL, a source layer, and a `fields` map that names a
    survey key. `village` (name-match) or `villageCode` (code-match) enables the
    per-village highlight/zoom; a survey-only source (Bhuvan Kerala) is valid —
    the app then renders the layer + popups but hides the per-village button."""
    cad = _web_config(state["slug"]).get("cadastre")
    if not cad:  # a state may ship no parcel layer at all
        return
    assert cad["url"].startswith("https://") and cad["url"].endswith(".pmtiles")
    assert cad["sourceLayer"], "cadastre needs a sourceLayer"
    f = cad.get("fields") or {}
    assert f.get("survey"), "cadastre fields must map a survey key"


def test_cadastre_config_matches_registry():
    """Each state's config.js cadastre block must equal config.py's registry, so
    a regenerated build and the committed files never drift."""
    import sys

    sys.path.insert(0, str(ROOT / "scraper"))
    import config

    for slug, code, *_ in STATES:
        assert _web_config(slug).get("cadastre") == config.STATES[code].get(
            "cadastre"
        ), f"{slug}: config.js cadastre differs from config.STATES[{code}]"


def test_feeds_config_matches_registry():
    """Each state's config.js runtime feeds (mandi prices, farmer schemes) and
    the static farm-inputs block must equal config.py's templates, so a
    regenerated build and the committed files never drift."""
    import sys

    sys.path.insert(0, str(ROOT / "scraper"))
    import config

    for slug, *_ in STATES:
        web = _web_config(slug)
        assert web.get("mandi") == {"url": config.MANDI_PRICES_URL.format(slug=slug)}
        assert web.get("schemes") == {"url": config.FARMER_SCHEMES_URL.format(slug=slug)}
        assert web.get("farm") == config.FARM_INPUTS, f"{slug}: farm block drifted"


# --------------------------------------------------------------------------- #
# cross-state invariant
# --------------------------------------------------------------------------- #
def test_village_codes_disjoint_across_states():
    """LGD village codes are globally unique, so no two states may overlap."""
    import itertools

    codes = {slug: {row[2] for row in load(slug, "villages.json")["rows"]} for slug, *_ in STATES}
    for a, b in itertools.combinations(codes, 2):
        assert codes[a].isdisjoint(codes[b]), f"village codes overlap between {a} and {b}"
