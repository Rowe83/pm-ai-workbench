from __future__ import annotations

from types import SimpleNamespace

from app.config import Settings
from app.services.need_stage import compute_stage, next_action


def _need(**kwargs):
    base = dict(
        id="x1",
        has_decision=False,
        proto_ready=False,
        proto_final=False,
        doc_ready=False,
        pkg_ready=False,
        tracking_ready=False,
        ui_link=None,
    )
    base.update(kwargs)
    return SimpleNamespace(**base)


def test_stage_and_next_action_matrix() -> None:
    skip = Settings(skip_ui_link=True, skip_tracking=True)

    assert compute_stage(_need()) == 0
    assert next_action(_need(), settings=skip)["label"] == "聊出结论"

    assert compute_stage(_need(has_decision=True)) == 1
    assert next_action(_need(has_decision=True), settings=skip)["act"] == "gen-proto"

    assert compute_stage(_need(has_decision=True, proto_ready=True)) == 2
    assert (
        next_action(_need(has_decision=True, proto_ready=True), settings=skip)["act"]
        == "finalize"
    )

    ready_final = _need(
        has_decision=True, proto_ready=True, proto_final=True, ui_link=None
    )
    assert next_action(ready_final, settings=skip)["act"] == "gen-doc"

    noskip = Settings(skip_ui_link=False, skip_tracking=True)
    assert next_action(ready_final, settings=noskip)["act"] == "ui-link"

    almost = _need(
        has_decision=True,
        proto_ready=True,
        proto_final=True,
        doc_ready=True,
        ui_link="https://example.com",
    )
    assert next_action(almost, settings=skip)["act"] == "pack"

    done = _need(
        has_decision=True,
        proto_ready=True,
        proto_final=True,
        doc_ready=True,
        pkg_ready=True,
    )
    assert compute_stage(done) == 4
    assert next_action(done, settings=skip)["disabled"] is True
