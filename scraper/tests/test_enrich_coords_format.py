"""enrich_coords writes coords.json in the pipeline's format (issue #226)."""

import json
import sys
from pathlib import Path

SCRAPER = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SCRAPER))

import config  # noqa: E402
import enrich_coords  # noqa: E402
from pipeline import dump_compact_dict_json  # noqa: E402


def _square(cx, cy, half=0.05):
    return {
        "type": "Polygon",
        "coordinates": [
            [
                [cx - half, cy - half],
                [cx + half, cy - half],
                [cx + half, cy + half],
                [cx - half, cy + half],
                [cx - half, cy - half],
            ]
        ],
    }


def test_enrich_writes_coords_like_pipeline(tmp_path, monkeypatch):
    code = next(iter(config.SLUG_BY_CODE))
    slug = config.SLUG_BY_CODE[code]
    web_data = tmp_path / slug / "web" / "data"
    web_data.mkdir(parents=True)
    (web_data / "regions.json").write_text(json.dumps({"mandals": [{"c": 10}]}), encoding="utf-8")
    (web_data / "villages.json").write_text(
        json.dumps(
            {
                "rows": [
                    ["Beta", 0, 200],
                    ["Alpha", 0, 30],
                    ["Nomatch", 0, 4000],
                ]
            }
        ),
        encoding="utf-8",
    )
    (web_data / "mandals.geojson").write_text(
        json.dumps(
            {
                "type": "FeatureCollection",
                "features": [
                    {"type": "Feature", "properties": {"c": 10}, "geometry": _square(78.0, 17.0)}
                ],
            }
        ),
        encoding="utf-8",
    )
    (web_data / "meta.json").write_text(
        json.dumps({"counts": {"with_coords": 0}}, indent=2), encoding="utf-8"
    )

    monkeypatch.setattr(enrich_coords, "ROOT", tmp_path)
    geo_idx = {"alpha": [(17.01, 78.01)], "beta": [(16.99, 77.99)]}
    result = enrich_coords.enrich(code, geo_idx)
    assert result["matched"] == 2

    written = (web_data / "coords.json").read_bytes()
    expected_path = tmp_path / "expected.json"
    dump_compact_dict_json(expected_path, json.loads(written))
    assert written == expected_path.read_bytes()
    assert written.endswith(b"\n")
    # Numeric key order: "30" before "200".
    assert written.index(b'"30"') < written.index(b'"200"')

    meta_bytes = (web_data / "meta.json").read_bytes()
    assert meta_bytes.endswith(b"\n")
    assert json.loads(meta_bytes)["counts"]["with_coords"] == 2
