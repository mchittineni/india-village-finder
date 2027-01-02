"""
Verify district identities, with only the known empty Mumbai city (27/482)
exception. The client is synthetic: no live LGD requests are made.
"""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import lgd_client
from pipeline import verify_live


@pytest.mark.parametrize(
    "state, live_codes, empty_codes, dump_codes, ok",
    [
        pytest.param(27, (1, 482), (482,), (1,), True, id="known-empty"),
        pytest.param(27, (1, 482), (), (1,), False, id="known-nonempty"),
        pytest.param(27, (1, 482), None, (1,), False, id="known-invalid-response"),
        pytest.param(28, (1, 482), (482,), (1,), False, id="wrong-state"),
        pytest.param(27, (1, 483), (483,), (1,), False, id="wrong-code"),
        pytest.param(27, (1, 482), (), (1, 999), False, id="same-count-replacement"),
        pytest.param(
            27, (1, 2, 482), (482,), (1, 999), False, id="same-adjusted-count-replacement"
        ),
        pytest.param(27, (1, 482), (), (1, 482), True, id="all-present"),
    ],
)
def test_live_district_codes_and_known_empty_exception(
    monkeypatch, state, live_codes, empty_codes, dump_codes, ok
):
    class FakeClient:
        def districts(self, requested_state):
            assert requested_state == state
            return [
                {
                    "districtCode": code,
                    "districtNameEnglish": (
                        "Mumbai City" if code in (482, 483) else f"District {code}"
                    ),
                }
                for code in live_codes
            ]

        def sub_districts(self, code):
            assert code in live_codes
            if empty_codes is None and code == 482:
                return None
            return [] if code in (empty_codes or ()) else [{"subDistrictCode": code * 10}]

    districts = {code: {"code": code, "name": f"District {code}"} for code in dump_codes}
    # Keep the first district's mandal count correct even in the replacement
    # cases: district identity, not an incidental downstream count, must fail.
    mandals = {
        code * 10: {"code": code * 10, "name": "M", "district_code": code}
        for code in dump_codes
        if code not in (empty_codes or ())
    }

    monkeypatch.setattr(lgd_client, "LGDClient", FakeClient)
    result = verify_live(state, districts, mandals)
    assert result["error"] is None
    assert result["ok"] is ok
    exempt = state == 27 and 482 in (empty_codes or ()) and 482 not in dump_codes
    district_check = result["checks"][0]
    assert district_check["live"] == len(live_codes) - int(exempt)
    assert district_check.get("without_villages", []) == (["Mumbai City"] if exempt else [])
