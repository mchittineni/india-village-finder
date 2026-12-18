"""
Each state's generated `web/config.js` must match what scraper/config.py
builds today. Without this, a config change (or a refresh that rewrote the
file) could sit on disk and never reach the live site.
"""

import sys
from pathlib import Path

import pytest

SCRAPER = Path(__file__).resolve().parent.parent
ROOT = SCRAPER.parent
sys.path.insert(0, str(SCRAPER))

from config import STATES  # noqa: E402
from pipeline import render_web_config  # noqa: E402


@pytest.mark.parametrize("code", sorted(STATES), ids=lambda c: STATES[c]["slug"])
def test_config_js_matches_config_py(code):
    cfg = STATES[code]
    path = ROOT / cfg["slug"] / "web" / "config.js"
    assert path.read_text(encoding="utf-8") == render_web_config(code, cfg), (
        f"{path.relative_to(ROOT)} is out of date with scraper/config.py; "
        "regenerate it with `python scraper/pipeline.py --offline --no-verify`"
    )
