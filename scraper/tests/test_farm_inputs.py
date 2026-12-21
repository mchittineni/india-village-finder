"""
The farm-inputs block (config.FARM_INPUTS) is curated by hand each NBS season
(Kharif: Apr-Sep, Rabi: Oct-Mar). Nothing else tells us when it goes stale, so
this test checks its `valid_until` date (#125).

Past `valid_until` it only warns: the weekly data refresh runs these tests, and
an old fertilizer label must not block new village data. After a 30-day grace
period it fails, so a forgotten season update can't linger.
"""

import datetime as dt
import sys
import warnings
from pathlib import Path

SCRAPER = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SCRAPER))

import config  # noqa: E402

GRACE_DAYS = 30
HOWTO = "update season, valid_until and prices in config.FARM_INPUTS and notes/reference/farm-input-rates.md"


def check_farm_inputs(farm: dict, today: dt.date) -> str | None:
    """Return "ok", "stale" (past valid_until, within grace) or raise
    AssertionError once the grace period is over."""
    until = dt.date.fromisoformat(farm["valid_until"])
    if today <= until:
        return "ok"
    late = (today - until).days
    assert (
        late <= GRACE_DAYS
    ), f"farm inputs for {farm['season']} expired on {until} ({late} days ago); {HOWTO}"
    return "stale"


def test_farm_inputs_have_season_and_valid_until():
    farm = config.FARM_INPUTS
    assert farm.get("season")
    dt.date.fromisoformat(farm["valid_until"])  # must be an ISO date


def test_farm_inputs_are_current():
    farm = config.FARM_INPUTS
    if check_farm_inputs(farm, dt.date.today()) == "stale":
        msg = f"farm inputs for {farm['season']} expired on {farm['valid_until']}; {HOWTO}"
        print(f"::warning::{msg}")
        warnings.warn(msg, stacklevel=1)


def test_check_farm_inputs_rules():
    farm = {"season": "Rabi 2026-27", "valid_until": "2027-03-31"}
    assert check_farm_inputs(farm, dt.date(2027, 3, 31)) == "ok"
    assert check_farm_inputs(farm, dt.date(2027, 4, 15)) == "stale"
    assert check_farm_inputs(farm, dt.date(2027, 4, 30)) == "stale"  # day 30
    try:
        check_farm_inputs(farm, dt.date(2027, 5, 1))  # day 31
    except AssertionError as e:
        assert "expired on 2027-03-31" in str(e)
    else:
        raise AssertionError("expected the check to fail after the grace period")
