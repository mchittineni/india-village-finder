"""
Contract tests for the static public API built by ``scraper/build_api.py``.

The API is built once (module fixture) from the committed per-state data into a
temp dir, then checked for completeness and consistency against the sources.
"""

import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scraper"))

import build_api  # noqa: E402
from config import STATES  # noqa: E402

BUILT = [c for c in sorted(STATES) if (ROOT / STATES[c]["slug"] / "web/data/meta.json").exists()]


def _src(slug: str, name: str):
    return json.loads((ROOT / slug / "web" / "data" / name).read_text(encoding="utf-8"))


def _get(out: Path, rel: str):
    return json.loads((out / rel).read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def api(tmp_path_factory):
    out = tmp_path_factory.mktemp("api") / "v1"
    writer = build_api.build(out)
    assert writer.files > 0
    return out


@pytest.fixture(scope="module")
def index(api):
    return _get(api, "index.json")


def test_index_shape(index):
    assert index["api_version"] == "v1"
    assert index["licence"]["name"].startswith("Government Open Data License")
    assert set(index["endpoints"]) == set(build_api.ENDPOINTS)
    assert [s["code"] for s in index["states"]] == BUILT


@pytest.mark.parametrize("code", BUILT, ids=[STATES[c]["slug"] for c in BUILT])
def test_state_counts_match_meta(api, index, code):
    slug = STATES[code]["slug"]
    meta = _src(slug, "meta.json")["counts"]
    entry = next(s for s in index["states"] if s["code"] == code)
    assert entry["counts"]["districts"] == meta["districts"]
    assert entry["counts"]["subdistricts"] == meta["mandals"]
    assert entry["counts"]["villages"] == meta["villages"]

    state = _get(api, f"states/{slug}.json")
    assert len(state["districts"]) == meta["districts"]
    assert sum(d["village_count"] for d in state["districts"]) == meta["villages"]


@pytest.mark.parametrize("code", BUILT, ids=[STATES[c]["slug"] for c in BUILT])
def test_every_village_and_subdistrict_has_a_file(api, code):
    slug = STATES[code]["slug"]
    rows = _src(slug, "villages.json")["rows"]
    regions = _src(slug, "regions.json")
    for row in rows:
        assert (api / "villages" / f"{row[2]}.json").is_file(), row
    total = 0
    for m in regions["mandals"]:
        sub = _get(api, f"subdistricts/{m['c']}.json")
        assert sub["village_count"] == len(sub["villages"]) == m["vc"]
        total += sub["village_count"]
    assert total == len(rows)
    for d in regions["districts"]:
        dist = _get(api, f"districts/{d['c']}.json")
        assert dist["village_count"] == d["vc"]


def test_pincodes_cover_every_village_with_a_pin(api):
    expected: dict[str, set[int]] = {}
    for code in BUILT:
        for row in _src(STATES[code]["slug"], "villages.json")["rows"]:
            if row[4]:
                expected.setdefault(row[4], set()).add(row[2])
    files = {p.stem for p in (api / "pincodes").glob("*.json")}
    assert files == set(expected)
    for pin in list(expected)[:200]:
        doc = _get(api, f"pincodes/{pin}.json")
        assert doc["village_count"] == len(doc["villages"])
        assert {v["code"] for v in doc["villages"]} == expected[pin]


def test_sample_village_round_trips(api):
    code = BUILT[0]
    slug = STATES[code]["slug"]
    regions = _src(slug, "regions.json")
    names = _src(slug, "names.json")
    translit = _src(slug, "names_translit.json")
    coords = _src(slug, "coords.json")
    for name, mi, vcode, cat, pin in _src(slug, "villages.json")["rows"][:50]:
        v = _get(api, f"villages/{vcode}.json")
        m = regions["mandals"][mi]
        d = regions["districts"][m["d"]]
        assert (v["code"], v["name"], v["pincode"]) == (vcode, name, pin or None)
        assert v["category"] == ("urban" if cat else "rural")
        assert v["subdistrict"]["code"] == m["c"] and v["district"]["code"] == d["c"]
        assert v["state"] == {"code": code, "slug": slug, "name": regions["state"]}
        native = names.get(str(vcode)) or translit.get(str(vcode))
        assert v["native_name"] == native
        if str(vcode) in names:
            assert v["native_source"] == "authoritative"
        pt = coords.get(str(vcode))
        assert (v["lat"], v["lon"]) == ((pt[0], pt[1]) if pt else (None, None))


def test_all_files_are_valid_json(api):
    for path in api.rglob("*.json"):
        json.loads(path.read_text(encoding="utf-8"))


def test_duplicate_codes_fail_loudly(monkeypatch, tmp_path):
    real = build_api.load_state

    def twice(code):
        st = real(code)
        if st is not None and code != BUILT[0]:
            st["villages"]["rows"].append(real(BUILT[0])["villages"]["rows"][0])
        return st

    monkeypatch.setattr(build_api, "load_state", twice)
    with pytest.raises(build_api.ApiBuildError, match="duplicate village"):
        build_api.build(tmp_path / "v1")
