from __future__ import annotations

from typing import Any


def build_stub_document(need_id: str, version: int) -> dict[str, Any]:
    """Return a valid explore ProtoDocument dict (camelCase keys)."""
    page_id = "page-login"
    return {
        "needId": need_id,
        "version": version,
        "status": "explore",
        "fidelity": "L2",
        "viewport": {"w": 375, "h": 812},
        "pages": [
            {"id": page_id, "name": "登录", "order": 0},
            {"id": "page-home", "name": "首页", "order": 1},
        ],
        "elements": [
            {
                "id": "el-h1",
                "pageId": page_id,
                "name": "标题",
                "role": "title",
                "docClauseId": None,
                "props": {"text": "登录", "fontsize": 18},
            },
            {
                "id": "el-phone",
                "pageId": page_id,
                "name": "手机号",
                "role": "input",
                "docClauseId": None,
                "props": {"text": "请输入 11 位手机号", "radius": 9},
            },
            {
                "id": "el-btn",
                "pageId": page_id,
                "name": "登录按钮",
                "role": "button",
                "docClauseId": None,
                "props": {"text": "登录", "background": "#5b5bea", "radius": 9},
            },
        ],
        "changes": [
            {
                "id": f"c-{version}",
                "text": "生成探索稿原型（stub）",
                "kind": "生成",
                "scope": "全局 · 2 屏",
                "source": "system",
                "at": "刚刚",
                "by": "系统",
            },
        ],
    }