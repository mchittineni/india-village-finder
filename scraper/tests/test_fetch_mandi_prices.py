"""
Unit tests for scraper/fetch_mandi_prices.py.

data.gov.in's `filters[state]` is a loose text match: asking for "Andhra
Pradesh" also returns Uttar / Madhya / Himachal Pradesh rows (#106). These
tests mock the API and check that only the requested state's rows are kept,
and that paging follows the records received, not the rows kept.
"""

import sys
from pathlib import Path
from unittest import mock

SCRAPER = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SCRAPER))

import fetch_mandi_prices as m  # noqa: E402


def _rec(state, district, price=2000):
    return {
        "state": state,
        "district": district,
        "market": f"{district} APMC",
        "commodity": "Paddy",
        "variety": "Common",
        "grade": "FAQ",
        "arrival_date": "20/12/2026",
        "min_price": price - 100,
        "max_price": price + 100,
        "modal_price": price,
    }


def _pages(*pages, total):
    return mock.Mock(side_effect=[{"records": list(p), "total": total} for p in pages])


def test_same_state_ignores_case_spaces_and_punctuation():
    assert m.same_state("Andhra Pradesh", "andhra  pradesh")
    assert m.same_state("Andhra-Pradesh", "Andhra Pradesh")
    assert not m.same_state("Uttar Pradesh", "Andhra Pradesh")
    assert not m.same_state(None, "Andhra Pradesh")
    assert not m.same_state("", "")


def test_keeps_only_the_requested_state():
    page = [
        _rec("Andhra Pradesh", "Guntur"),
        _rec("Uttar Pradesh", "Agra"),
        _rec("Madhya Pradesh", "Indore"),
        _rec("andhra pradesh", "Krishna"),
        _rec(None, "Unknown"),
    ]
    with mock.patch.object(m, "_get", _pages(page, total=5)):
        rows, dropped = m.fetch_state_prices("Andhra Pradesh", mock.Mock())
    districts = [r[m.COLUMNS.index("district")] for r in rows]
    assert districts == ["Guntur", "Krishna"]
    assert dropped == 3
    assert rows[0] == [
        "Guntur",
        "Guntur APMC",
        "Paddy",
        "Common",
        "FAQ",
        "20/12/2026",
        1900,
        2100,
        2000,
    ]


def test_pages_by_records_received_not_rows_kept():
    # 4 records in two pages; most are another state. Paging on kept rows would
    # ask for offset 1 and loop past the end; paging on received asks for 2.
    first = [_rec("Uttar Pradesh", "Agra"), _rec("Andhra Pradesh", "Guntur")]
    second = [_rec("Himachal Pradesh", "Kangra"), _rec("Andhra Pradesh", "Kurnool")]
    get = _pages(first, second, total=4)
    with mock.patch.object(m, "_get", get):
        rows, dropped = m.fetch_state_prices("Andhra Pradesh", mock.Mock())
    assert [r[0] for r in rows] == ["Guntur", "Kurnool"]
    assert dropped == 2
    offsets = [c.args[1]["offset"] for c in get.call_args_list]
    assert offsets == [0, 2]


def test_stops_on_an_empty_page():
    get = _pages([_rec("Andhra Pradesh", "Guntur")], [], total=50)
    with mock.patch.object(m, "_get", get):
        rows, dropped = m.fetch_state_prices("Andhra Pradesh", mock.Mock())
    assert len(rows) == 1 and dropped == 0
    assert get.call_count == 2
