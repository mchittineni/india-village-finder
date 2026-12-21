"""
Unit tests for the data.gov.in LGD fetcher (scraper/lgd_datagov.py) and the
pipeline's handling of a transient upstream outage.

data.gov.in is flaky (transient 5xx), so the retry/backoff, offset pagination,
cached-CSV fallback and DataGovUnavailable skip are the logic most likely to
break silently. These tests mock the network entirely (no live calls) and stub
sleep so they run instantly.
"""

import csv
import sys
from pathlib import Path
from unittest import mock

import pytest

SCRAPER = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SCRAPER))

import lgd_datagov as m  # noqa: E402
import requests  # noqa: E402


class FakeResp:
    def __init__(self, status=200, payload=None, headers=None):
        self.status_code = status
        self._payload = payload or {}
        self.headers = headers or {}

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}", response=self)

    def json(self):
        return self._payload


@pytest.fixture(autouse=True)
def _no_sleep():
    with mock.patch.object(m.time, "sleep", lambda *_: None):
        yield


def _rec(vc, pin="500001"):
    return {
        "stateCode": 28,
        "districtCode": 1,
        "subdistrictCode": 2,
        "villageCode": vc,
        "villageNameEnglish": f"V{vc}",
        "districtNameEnglish": "D",
        "subdistrictNameEnglish": "S",
        "pincode": pin,
    }


# --- _get retry/backoff -----------------------------------------------------
def test_get_retries_then_succeeds():
    ok = FakeResp(200, {"records": [_rec(1)], "total": 1})
    session = mock.MagicMock()
    session.get.side_effect = [FakeResp(502), FakeResp(503), ok]
    data = m._get(session, {"x": 1})
    assert data["total"] == 1
    assert session.get.call_count == 3


def test_get_exhausts_retries_and_raises():
    session = mock.MagicMock()
    session.get.side_effect = lambda *a, **k: FakeResp(502)
    with pytest.raises(requests.HTTPError):
        m._get(session, {"x": 1}, retries=3)
    assert session.get.call_count == 3


# --- offset pagination ------------------------------------------------------
def test_fetch_state_records_paginates_by_returned_count():
    # total 25, server returns pages of 10, 10, 5 (advance by len(recs), not PAGE)
    pages = [
        FakeResp(200, {"records": [_rec(i) for i in range(10)], "total": 25}),
        FakeResp(200, {"records": [_rec(i) for i in range(10, 20)], "total": 25}),
        FakeResp(200, {"records": [_rec(i) for i in range(20, 25)], "total": 25}),
    ]
    session = mock.MagicMock()
    session.get.side_effect = pages
    out = m.fetch_state_records(28, session)
    assert len(out) == 25
    assert session.get.call_count == 3


def test_fetch_state_records_incomplete_raises():
    # total says 25 but the feed dries up at 10 -> surface an error (need real key)
    session = mock.MagicMock()
    session.get.side_effect = [
        FakeResp(200, {"records": [_rec(i) for i in range(10)], "total": 25}),
        FakeResp(200, {"records": [], "total": 25}),
    ]
    with pytest.raises(RuntimeError, match="of 25"):
        m.fetch_state_records(28, session)


# --- _write_csvs ------------------------------------------------------------
def test_write_csvs_headers_and_village_dedup(tmp_path):
    records = [_rec(1), _rec(1, pin="500002"), _rec(2, pin="")]  # dup vc=1, blank pin
    paths = m._write_csvs(records, tmp_path, "2026-01-01", 28)
    assert set(paths) == {"districts", "subdistricts", "villages", "pincode_villages"}
    assert paths["villages"].name == "villages.28.2026-01-01.csv"

    vills = list(csv.DictReader(paths["villages"].open(encoding="utf-8")))
    assert [r["Village Code"] for r in vills] == ["1", "2"]  # deduped by code

    dists = list(csv.DictReader(paths["districts"].open(encoding="utf-8")))
    assert dists[0]["District Name (In English)"] == "D"

    pins = list(csv.DictReader(paths["pincode_villages"].open(encoding="utf-8")))
    assert [r["Village Code"] for r in pins] == ["1"]  # only the one with a pincode


# --- fetch_datagov offline + outage handling --------------------------------
def _seed_csvs(raw, state=28, date="2026-01-01", village=9):
    (raw / f"districts.{state}.{date}.csv").write_text(
        f"State Code,District Code,District Name (In English)\n{state},1,D\n"
    )
    (raw / f"subdistricts.{state}.{date}.csv").write_text(
        f"State Code,District Code,Sub-District Code,Sub-District Name\n{state},1,2,S\n"
    )
    (raw / f"villages.{state}.{date}.csv").write_text(
        "State Code,Sub-District Code,Village Code,Village Name (In English)\n"
        f"{state},2,{village},V{village}\n"
    )


class DownSession:
    headers: dict = {}

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def get(self, *a, **k):
        return FakeResp(502)


def test_fetch_datagov_offline_reuses_cached_csvs(tmp_path):
    _seed_csvs(tmp_path)
    paths = m.fetch_datagov([28], tmp_path, offline=True)
    assert paths[28]["villages"].name == "villages.28.2026-01-01.csv"


def test_offline_never_uses_another_states_cache(tmp_path):
    # Only AP (28) is cached: a Telangana (36) run must fail, not build AP's rows.
    _seed_csvs(tmp_path, state=28)
    with pytest.raises(RuntimeError, match="state 36"):
        m.fetch_datagov([36], tmp_path, offline=True)


def test_offline_picks_newest_date_not_last_name(tmp_path):
    # "25Sep2026" sorted after "13Dec2026" by name; ISO dates sort correctly.
    _seed_csvs(tmp_path, date="2026-09-25", village=1)
    _seed_csvs(tmp_path, date="2026-12-13", village=2)
    paths = m.fetch_datagov([28], tmp_path, offline=True)
    assert paths[28]["villages"].name == "villages.28.2026-12-13.csv"


def test_offline_ignores_old_cache_names_without_state(tmp_path):
    (tmp_path / "villages.13Dec2026.csv").write_text("State Code\n28\n")
    with pytest.raises(RuntimeError, match="no cached"):
        m.fetch_datagov([28], tmp_path, offline=True)


def test_source_date_keeps_the_site_format(tmp_path):
    _seed_csvs(tmp_path, date="2026-12-20")
    paths = m.fetch_datagov([28], tmp_path, offline=True)
    assert m.source_date(paths[28]) == "20Dec2026"


def test_fetch_datagov_falls_back_to_cache_on_outage(tmp_path):
    _seed_csvs(tmp_path)
    with mock.patch.object(m.requests, "Session", lambda: DownSession()):
        paths = m.fetch_datagov([28], tmp_path)
    assert paths[28]["villages"].name == "villages.28.2026-01-01.csv"


def test_fetch_datagov_unavailable_when_no_cache(tmp_path):
    with mock.patch.object(m.requests, "Session", lambda: DownSession()):
        with pytest.raises(m.DataGovUnavailable):
            m.fetch_datagov([28], tmp_path)


def test_outage_uses_each_states_own_cache(tmp_path):
    # AP cached, Telangana not: the outage must not hand AP's file to Telangana.
    _seed_csvs(tmp_path, state=28)
    with mock.patch.object(m.requests, "Session", lambda: DownSession()):
        with pytest.raises(m.DataGovUnavailable, match="state 36"):
            m.fetch_datagov([28, 36], tmp_path)


# --- an empty answer is an error, not an empty state ------------------------
def test_total_zero_is_an_error():
    session = mock.MagicMock()
    session.get.side_effect = [FakeResp(200, {"records": [], "total": 0})]
    with pytest.raises(m.EmptyStateError, match="no village records"):
        m.fetch_state_records(36, session)


def test_missing_total_and_no_records_is_an_error():
    session = mock.MagicMock()
    session.get.side_effect = [FakeResp(200, {"records": []})]
    with pytest.raises(m.EmptyStateError):
        m.fetch_state_records(36, session)


# --- pipeline skips (exit 75) on a transient outage -------------------------
def test_pipeline_exits_75_on_datagov_unavailable(monkeypatch):
    import pipeline

    monkeypatch.setattr(sys, "argv", ["pipeline.py", "--no-verify"])
    monkeypatch.setattr(
        pipeline,
        "fetch_datagov",
        mock.Mock(side_effect=m.DataGovUnavailable("simulated outage")),
    )
    with pytest.raises(SystemExit) as ei:
        pipeline.main()
    assert ei.value.code == 75


# --- pipeline refuses to write a state that is empty or shrank a lot ---------
def test_check_village_count_rules():
    import pipeline

    cfg = {"name": "Telangana"}
    assert "0 villages" in pipeline.check_village_count(cfg, 0, 11285)
    assert "0 villages" in pipeline.check_village_count(cfg, 0, None, force=True)
    assert "--force" in pipeline.check_village_count(cfg, 9000, 11285)  # -20%
    assert pipeline.check_village_count(cfg, 9000, 11285, force=True) is None
    assert pipeline.check_village_count(cfg, 10800, 11285) is None  # -4%, normal churn
    assert pipeline.check_village_count(cfg, 11400, 11285) is None  # growth
    assert pipeline.check_village_count(cfg, 50, None) is None  # no previous build


def test_pipeline_writes_nothing_when_a_state_is_empty(monkeypatch, tmp_path):
    import pipeline

    good = (
        {1: {"code": 1, "name": "D"}},
        {2: {"code": 2, "name": "S", "district_code": 1}},
        [{"code": 9}],
    )
    monkeypatch.setattr(sys, "argv", ["pipeline.py", "--no-verify"])
    monkeypatch.setattr(pipeline, "fetch_datagov", lambda *a: {sc: {} for sc in a[0]})
    monkeypatch.setattr(
        pipeline, "load_state", lambda paths, sc: ({}, {}, []) if sc == 36 else good
    )
    monkeypatch.setattr(pipeline, "committed_village_count", lambda cfg: None)
    build = mock.Mock()
    monkeypatch.setattr(pipeline, "build_state", build)
    with pytest.raises(SystemExit) as ei:
        pipeline.main()
    assert ei.value.code not in (0, None, 75)
    assert "Telangana" in str(ei.value.code)
    build.assert_not_called()


def test_pipeline_aborts_cleanly_without_a_cache_for_the_state(monkeypatch):
    import pipeline

    monkeypatch.setattr(sys, "argv", ["pipeline.py", "--state", "tg", "--offline"])
    monkeypatch.setattr(
        pipeline,
        "fetch_datagov",
        mock.Mock(side_effect=RuntimeError("offline: no cached villages CSV for state 36")),
    )
    with pytest.raises(SystemExit) as ei:
        pipeline.main()
    assert "nothing was written" in str(ei.value.code)
