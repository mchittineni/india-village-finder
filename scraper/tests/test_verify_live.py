"""
The live LGD cross-check: a district with no sub-districts (Mumbai city) may be
missing from the village feed, but any other missing district must fail.
"""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import lgd_client
from pipeline import verify_live

LIVE = [
    {"districtCode": 1, "districtNameEnglish": "Rural"},
    {"districtCode": 2, "districtNameEnglish": "City"},
]
DISTRICTS = {1: {"code": 1, "name": "Rural"}}
MANDALS = {10: {"code": 10, "name": "M", "district_code": 1}}


@pytest.mark.parametrize("city_subs, ok", [([], True), ([{"code": 20}], False)])
def test_missing_district_passes_only_without_sub_districts(monkeypatch, city_subs, ok):
    class FakeClient:
        def districts(self, _state):
            return LIVE

        def sub_districts(self, code):
            return [{"code": 10}] if code == 1 else city_subs

    monkeypatch.setattr(lgd_client, "LGDClient", FakeClient)
    result = verify_live(27, DISTRICTS, MANDALS)
    assert result["error"] is None
    assert result["ok"] is ok
