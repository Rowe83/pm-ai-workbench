"""Compute Need.stage and next_action (server-side; do not hardcode in UI)."""

from __future__ import annotations

from typing import Any, Dict, Protocol

from app.config import Settings, get_settings

STAGES = ("聊清楚", "出原型", "改原型", "出文档", "已交付")


class NeedLike(Protocol):
    id: str
    has_decision: bool
    proto_ready: bool
    proto_final: bool
    doc_ready: bool
    pkg_ready: bool
    tracking_ready: bool
    ui_link: str | None


def compute_stage(need: NeedLike) -> int:
    if need.pkg_ready:
        return 4
    if need.doc_ready:
        return 3
    if need.proto_final or need.proto_ready:
        return 2
    if not need.has_decision:
        return 0
    return 1


def stage_label(stage: int) -> str:
    if 0 <= stage < len(STAGES):
        return STAGES[stage]
    return STAGES[0]


def next_action(
    need: NeedLike, *, settings: Settings | None = None
) -> Dict[str, Any]:
    cfg = settings or get_settings()
    skip_ui = cfg.skip_ui_link
    skip_tracking = cfg.skip_tracking

    if not need.has_decision:
        return _action("聊出结论", "go-ws", need.id)
    if not need.proto_ready:
        return _action("生成原型", "gen-proto", need.id)
    if not need.proto_final:
        return _action("定稿", "finalize", need.id)
    if not skip_ui and not need.ui_link:
        return _action("关联 UI 定稿", "ui-link", need.id)
    if not need.doc_ready:
        return _action("生成需求文档", "gen-doc", need.id)
    if not skip_tracking and not need.tracking_ready:
        return _action("生成埋点需求", "trk-gen", need.id)
    if not need.pkg_ready:
        return _action("打包交付", "pack", need.id)
    return _action("已交付", "", need.id, disabled=True)


def _action(
    label: str, act: str, need_id: str, *, disabled: bool = False
) -> Dict[str, Any]:
    return {
        "label": label,
        "act": act,
        "need_id": need_id,
        "disabled": disabled,
    }
