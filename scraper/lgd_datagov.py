#!/usr/bin/env python3
"""
lgd_datagov.py — pull LGD village data straight from the official Open Government
Data platform (data.gov.in), instead of the community ramSeraph mirror.

Why: the ramSeraph mirror scrapes lgdirectory.gov.in and breaks its captchas with
OCR. data.gov.in republishes the same LGD data as an official API — no captcha,
refreshed ~daily — so we can drop that extra hop and the captcha dependency.

Source resource: "Local Government Directory (LGD) - Villages with PIN Codes".
Each record carries state/district/subdistrict/village codes + English names +
pincode, which is everything the pipeline needs to build districts, subdistricts,
villages and the pincode mapping. (Village Category / local-script name are not in
this feed — the web app no longer shows the rural/urban badge, and local names are
covered by transliteration.)

We fetch per state (server-side filter) with offset pagination and write the same
four CSVs the pipeline already parses, one set per state, named
``<kind>.<state code>.<YYYY-MM-DD>.csv``. The state code in the name means a cached
file is only ever reused for its own state, and the ISO date sorts correctly.

API key: read from $DATA_GOV_KEY; falls back to data.gov.in's public sample key,
which is heavily rate-limited — register a free key at https://data.gov.in/ and
set DATA_GOV_KEY for real runs.
"""

from __future__ import annotations

import csv
import datetime as dt
import os
import time
from pathlib import Path

import requests

# "Local Government Directory (LGD) - Villages with PIN Codes"
RESOURCE_ID = "f17a1608-5f10-4610-bb50-a63c80d83974"
API_URL = f"https://api.data.gov.in/resource/{RESOURCE_ID}"
# data.gov.in's documented public sample key (rate-limited; override via env).
SAMPLE_KEY = "579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b"
PAGE = 1000  # rows per request
# data.gov.in sits behind a WAF that answers HTTP 502 to python-requests' /
# python-urllib3's default User-Agent (since ~Jul 2026), while other UAs pass.
# Identify ourselves honestly instead.
USER_AGENT = "india-village-finder/1.0 (+https://github.com/mchittineni/india-village-finder)"

KINDS = ("districts", "subdistricts", "villages", "pincode_villages")
CACHE_DATE = "%Y-%m-%d"  # ISO, so file names sort by date


class EmptyStateError(RuntimeError):
    """data.gov.in answered, but with no villages for a state.

    Not an outage (the API worked), so it must fail the run instead of
    skipping it, and it must never reach the build as an empty dataset."""


def _api_key() -> str:
    return os.environ.get("DATA_GOV_KEY") or SAMPLE_KEY


def _get(session: requests.Session, params: dict, retries: int = 8, url: str = API_URL) -> dict:
    """GET one page with retry/backoff — data.gov.in regularly returns transient
    5xx/429 and dropped connections. Back off exponentially (honouring any
    ``Retry-After`` header) so a flaky upstream doesn't fail the whole run.

    ``url`` defaults to the LGD resource; other data.gov.in fetchers (mandi
    prices) reuse this helper with their own resource URL."""
    delay = 3.0
    last: Exception | None = None
    for attempt in range(retries):
        try:
            resp = session.get(url, params=params, timeout=90)
            if resp.status_code in (429, 500, 502, 503, 504):
                raise requests.HTTPError(f"HTTP {resp.status_code}", response=resp)
            resp.raise_for_status()
            return resp.json()
        except (requests.RequestException, ValueError) as e:
            last = e
            if attempt == retries - 1:
                break
            wait = delay
            resp = getattr(e, "response", None)
            if resp is not None:
                try:
                    wait = max(wait, float(resp.headers.get("Retry-After", 0)))
                except (TypeError, ValueError):
                    pass
            print(
                f"  [retry] {e} — waiting {min(wait, 60.0):.0f}s "
                f"(attempt {attempt + 1}/{retries})"
            )
            time.sleep(min(wait, 60.0))
            delay = min(delay * 2, 60.0)
    assert last is not None
    raise last


def fetch_state_records(state_code: int, session: requests.Session) -> list[dict]:
    """Return all village records for one state via offset pagination.

    The page size is whatever the key allows (a registered key returns up to
    `limit`; the public sample key caps at 10), so we advance the offset by the
    number of rows actually returned rather than by the requested limit."""
    key = _api_key()
    out: list[dict] = []
    offset = 0
    total = None
    while True:
        data = _get(
            session,
            {
                "api-key": key,
                "format": "json",
                "limit": PAGE,
                "offset": offset,
                "filters[stateCode]": state_code,
                "sort[villageCode]": "asc",
            },
        )
        recs = data.get("records") or []
        if total is None:
            total = int(data.get("total") or 0)
        out.extend(recs)
        if not recs or len(out) >= total:
            break
        offset += len(recs)
    if not out:
        raise EmptyStateError(
            f"state {state_code}: data.gov.in returned no village records "
            f"(total={total}); refusing to treat the state as empty"
        )
    if len(out) < total:
        raise RuntimeError(
            f"state {state_code}: got {len(out)} of {total} records — "
            f"set a registered DATA_GOV_KEY (the sample key caps pages at 10 rows)"
        )
    return out


def cache_name(kind: str, state_code: int, date: str) -> str:
    """File name of one cached CSV: ``<kind>.<state code>.<YYYY-MM-DD>.csv``."""
    return f"{kind}.{int(state_code)}.{date}.csv"


def _write_csvs(records: list[dict], raw: Path, date: str, state_code: int) -> dict[str, Path]:
    """Derive the four LGD CSVs (districts/subdistricts/villages/pincode_villages)
    for one state from its flat village records, with headers the pipeline's
    column detection already understands."""
    districts: dict[tuple, str] = {}
    subdistricts: dict[tuple, str] = {}
    villages: dict[int, dict] = {}  # by village code (dedupe multi-pincode rows)
    for r in records:
        sc, dc = r.get("stateCode"), r.get("districtCode")
        sd, vc = r.get("subdistrictCode"), r.get("villageCode")
        if dc is not None:
            districts[(sc, dc)] = r.get("districtNameEnglish", "")
        if sd is not None:
            subdistricts[(sc, dc, sd)] = r.get("subdistrictNameEnglish", "")
        if vc is not None and vc not in villages:
            villages[vc] = r

    paths: dict[str, Path] = {}

    def dump(kind: str, header: list[str], rows):
        p = raw / cache_name(kind, state_code, date)
        with open(p, "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh)
            w.writerow(header)
            w.writerows(rows)
        paths[kind] = p

    dump(
        "districts",
        ["State Code", "District Code", "District Name (In English)"],
        ([sc, dc, name] for (sc, dc), name in sorted(districts.items())),
    )
    dump(
        "subdistricts",
        ["State Code", "District Code", "Sub-District Code", "Sub-District Name"],
        ([sc, dc, sd, name] for (sc, dc, sd), name in sorted(subdistricts.items())),
    )
    dump(
        "villages",
        ["State Code", "Sub-District Code", "Village Code", "Village Name (In English)"],
        (
            [r.get("stateCode"), r.get("subdistrictCode"), vc, r.get("villageNameEnglish", "")]
            for vc, r in sorted(villages.items())
        ),
    )
    dump(
        "pincode_villages",
        ["State Code", "Village Code", "Pincode"],
        (
            [r.get("stateCode"), vc, r.get("pincode")]
            for vc, r in sorted(villages.items())
            if r.get("pincode")
        ),
    )
    return paths


class DataGovUnavailable(RuntimeError):
    """data.gov.in was unreachable after retries and no cached CSVs exist to reuse.

    Signals a *transient* upstream outage (as opposed to a bug), so a scheduled
    caller can treat it as a skip rather than a hard failure."""


def _reuse_csvs(raw: Path, why: str, state_code: int) -> dict[str, Path]:
    """Reuse the most recent cached CSVs for ``state_code`` in ``raw``; used by
    ``--offline`` and as a fallback when the live API is unreachable.

    Only files carrying this state's code are considered, so one state's data
    can never be built as another's. Old cache files without a state code in
    their name are ignored."""
    paths: dict[str, Path] = {}
    for kind in KINDS:
        found = sorted(
            (p for p in raw.glob(f"{kind}.{int(state_code)}.*.csv") if _cache_date(p.name)),
            key=lambda p: _cache_date(p.name),
        )
        if found:
            paths[kind] = found[-1]
        elif kind != "pincode_villages":
            raise RuntimeError(f"{why}: no cached {kind} CSV for state {state_code} in {raw}")
    print(f"[{why}] state {state_code}: using {', '.join(p.name for p in paths.values())}")
    return paths


def _cache_date(name: str) -> dt.date | None:
    """The date in a cache file name, or None if the name isn't in the current
    ``<kind>.<state>.<YYYY-MM-DD>.csv`` form."""
    parts = name.split(".")
    if len(parts) != 4 or parts[3] != "csv":
        return None
    try:
        return dt.datetime.strptime(parts[2], CACHE_DATE).date()
    except ValueError:
        return None


def source_date(paths: dict[str, Path]) -> str:
    """The LGD dump date of a state's CSVs, as shown on the site and in
    releases (``20Dec2026``), or ``"unknown"``."""
    d = _cache_date(paths["villages"].name)
    return d.strftime("%d%b%Y") if d else "unknown"


def fetch_datagov(state_codes, raw: Path, offline: bool = False) -> dict[int, dict[str, Path]]:
    """Fetch the given states from data.gov.in and write each state's LGD CSVs
    into ``raw``. With ``offline=True`` reuse each state's most recent cached
    CSVs instead.

    Returns ``{state code: {kind: path}}``. On a transient upstream failure the
    remaining states fall back to their own cached CSVs; if a state has none,
    raise :class:`DataGovUnavailable` so the caller can skip this run rather
    than crash. An empty answer for a state raises :class:`EmptyStateError`."""
    raw.mkdir(parents=True, exist_ok=True)
    if offline:
        return {sc: _reuse_csvs(raw, "offline", sc) for sc in state_codes}

    date = dt.date.today().strftime(CACHE_DATE)
    out: dict[int, dict[str, Path]] = {}
    down: Exception | None = None
    with requests.Session() as s:
        s.headers["User-Agent"] = USER_AGENT
        for sc in state_codes:
            if down is None:
                try:
                    recs = fetch_state_records(sc, s)
                except requests.RequestException as e:
                    down = e  # don't spend more retries on the other states
                else:
                    print(f"[data.gov.in] state {sc}: {len(recs)} village records")
                    out[sc] = _write_csvs(recs, raw, date, sc)
                    print(f"[data.gov.in] wrote {', '.join(p.name for p in out[sc].values())}")
                    continue
            try:
                out[sc] = _reuse_csvs(raw, "data.gov.in unreachable, reusing cache", sc)
            except RuntimeError:
                raise DataGovUnavailable(
                    f"data.gov.in unreachable and no cached CSVs for state {sc}: {down}"
                ) from down
            print(f"[data.gov.in] WARNING: live fetch failed ({down}); reused cached CSVs")
    return out
