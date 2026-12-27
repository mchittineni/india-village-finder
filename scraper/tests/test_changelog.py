"""Refresh summaries compare village names separately from administrative changes."""

import json
from pathlib import Path

import pytest


@pytest.fixture
def summarize(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1]))
    import changelog

    monkeypatch.setattr(changelog, "ROOT", tmp_path)
    csv = "demo/data/demo_villages.csv"
    meta = "demo/web/data/meta.json"
    header = "Village Code,Village,Mandal,District,Village (Native)\n"
    counts = {"districts": 1, "mandals": 1, "villages": 1}
    before = {
        csv: header + "1,Demo,M,D,పాత\n",
        meta: json.dumps({"counts": {**counts, "with_coords": 1}}),
    }
    monkeypatch.setattr(changelog, "git_show", before.get)
    for path in before:
        (tmp_path / path).parent.mkdir(parents=True)
    (tmp_path / meta).write_text(json.dumps({"counts": counts}), encoding="utf-8")

    def run(native, mandal="M"):
        (tmp_path / csv).write_text(header + f"1,Demo,{mandal},D,{native}\n", encoding="utf-8")
        return changelog.state_section("Demo", "demo")

    return run


def test_native_name_change(summarize):
    section, changed = summarize("కొత్త")
    assert changed
    assert "1 native name changed" in section
    assert "0 reclassified/renamed" in section
    assert "Demo" in section
    assert "పాత → కొత్త" in section


def test_missing_coordinate_count_is_ignored(summarize):
    section, changed = summarize("పాత")
    assert not changed
    assert "No village-level changes" in section


def test_move_and_native_name_change(summarize):
    section, changed = summarize("కొత్త", "Other")
    assert changed
    assert "1 reclassified/renamed" in section
    assert "1 native name changed" in section
