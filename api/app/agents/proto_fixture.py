from __future__ import annotations

from typing import Any

VALID_INTENTS = frozenset({"h5", "admin"})

VIEWPORTS: dict[str, dict[str, int]] = {
    "h5": {"w": 375, "h": 812},
    "admin": {"w": 960, "h": 640},
}


def _h5_document(need_id: str, version: int) -> dict[str, Any]:
    page_login = "page-login"
    page_home = "page-home"
    return {
        "needId": need_id,
        "version": version,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "h5",
        "viewport": dict(VIEWPORTS["h5"]),
        "pages": [
            {
                "id": page_login,
                "name": "登录",
                "order": 0,
                "tree": {
                    "id": "n-login-root",
                    "type": "stack",
                    "children": [
                        {
                            "id": "n-login-hero",
                            "type": "section",
                            "children": [
                                {
                                    "id": "n-login-title",
                                    "type": "title",
                                    "bindElementId": "el-h1",
                                },
                                {
                                    "id": "n-login-sub",
                                    "type": "subtitle",
                                    "bindElementId": "el-sub",
                                },
                            ],
                        },
                        {
                            "id": "n-login-form",
                            "type": "section",
                            "children": [
                                {
                                    "id": "n-login-phone",
                                    "type": "input",
                                    "bindElementId": "el-phone",
                                },
                                {
                                    "id": "n-login-btn",
                                    "type": "button",
                                    "bindElementId": "el-btn",
                                },
                            ],
                        },
                        {
                            "id": "n-login-footer",
                            "type": "footer",
                            "children": [
                                {
                                    "id": "n-login-tip",
                                    "type": "tip",
                                    "bindElementId": "el-tip",
                                },
                            ],
                        },
                    ],
                },
            },
            {
                "id": page_home,
                "name": "首页",
                "order": 1,
                "tree": {
                    "id": "n-home-root",
                    "type": "stack",
                    "children": [
                        {
                            "id": "n-home-hero",
                            "type": "section",
                            "children": [
                                {
                                    "id": "n-home-title",
                                    "type": "title",
                                    "bindElementId": "el-home-h1",
                                },
                            ],
                        },
                        {
                            "id": "n-home-body",
                            "type": "section",
                            "children": [
                                {
                                    "id": "n-home-text",
                                    "type": "text",
                                    "bindElementId": "el-home-text",
                                },
                            ],
                        },
                    ],
                },
            },
        ],
        "elements": [
            {
                "id": "el-h1",
                "pageId": page_login,
                "name": "标题",
                "role": "title",
                "docClauseId": "3.1",
                "props": {"text": "登录", "fontsize": 18},
            },
            {
                "id": "el-sub",
                "pageId": page_login,
                "name": "副标题",
                "role": "subtitle",
                "docClauseId": "3.1",
                "props": {"text": "请输入手机号完成登录", "fontsize": 13},
            },
            {
                "id": "el-phone",
                "pageId": page_login,
                "name": "手机号",
                "role": "input",
                "docClauseId": "3.2",
                "props": {"text": "请输入 11 位手机号", "radius": 9},
            },
            {
                "id": "el-btn",
                "pageId": page_login,
                "name": "登录按钮",
                "role": "button",
                "docClauseId": "3.3",
                "props": {"text": "登录", "background": "#5b5bea", "radius": 9},
                "interactions": [
                    {
                        "trigger": "click",
                        "actions": [{"kind": "navigate", "pageId": page_home}],
                    }
                ],
            },
            {
                "id": "el-tip",
                "pageId": page_login,
                "name": "底部提示",
                "role": "tip",
                "docClauseId": "3.4",
                "props": {"text": "未注册手机号将自动创建账号"},
                "interactions": [
                    {
                        "trigger": "click",
                        "actions": [{"kind": "setUiState", "uiState": "error"}],
                    }
                ],
            },
            {
                "id": "el-home-h1",
                "pageId": page_home,
                "name": "首页标题",
                "role": "title",
                "docClauseId": "3.1",
                "props": {"text": "首页", "fontsize": 18},
            },
            {
                "id": "el-home-text",
                "pageId": page_home,
                "name": "首页说明",
                "role": "text",
                "docClauseId": "3.2",
                "props": {"text": "登录后进入首页"},
                "interactions": [
                    {
                        "trigger": "click",
                        "actions": [{"kind": "navigate", "pageId": page_login}],
                    }
                ],
            },
        ],
        "changes": [
            {
                "id": f"c-{version}",
                "text": "生成探索稿原型（stub · h5）",
                "kind": "生成",
                "scope": "全局 · 2 屏",
                "source": "system",
                "at": "刚刚",
                "by": "系统",
            },
        ],
    }


def _admin_document(need_id: str, version: int) -> dict[str, Any]:
    page_id = "page-admin"
    return {
        "needId": need_id,
        "version": version,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "admin",
        "viewport": dict(VIEWPORTS["admin"]),
        "pages": [
            {
                "id": page_id,
                "name": "中台概览",
                "order": 0,
                "tree": {
                    "id": "n-admin-root",
                    "type": "stack",
                    "children": [
                        {
                            "id": "n-admin-header",
                            "type": "header",
                            "children": [
                                {
                                    "id": "n-admin-title",
                                    "type": "title",
                                    "bindElementId": "el-admin-title",
                                },
                            ],
                        },
                        {
                            "id": "n-admin-body",
                            "type": "stack",
                            "children": [
                                {
                                    "id": "n-admin-sidebar",
                                    "type": "sidebar",
                                    "children": [
                                        {
                                            "id": "n-admin-nav",
                                            "type": "text",
                                            "bindElementId": "el-admin-nav",
                                        },
                                    ],
                                },
                                {
                                    "id": "n-admin-main",
                                    "type": "main",
                                    "children": [
                                        {
                                            "id": "n-admin-section",
                                            "type": "section",
                                            "children": [
                                                {
                                                    "id": "n-admin-heading",
                                                    "type": "subtitle",
                                                    "bindElementId": "el-admin-heading",
                                                },
                                                {
                                                    "id": "n-admin-action",
                                                    "type": "button",
                                                    "bindElementId": "el-admin-btn",
                                                },
                                            ],
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            },
        ],
        "elements": [
            {
                "id": "el-admin-title",
                "pageId": page_id,
                "name": "顶栏标题",
                "role": "title",
                "docClauseId": "3.1",
                "props": {"text": "运营中台", "fontsize": 16},
            },
            {
                "id": "el-admin-nav",
                "pageId": page_id,
                "name": "侧栏导航",
                "role": "text",
                "docClauseId": "3.2",
                "props": {"text": "概览 / 配置 / 报表"},
            },
            {
                "id": "el-admin-heading",
                "pageId": page_id,
                "name": "主区标题",
                "role": "subtitle",
                "docClauseId": "3.3",
                "props": {"text": "今日概览", "fontsize": 14},
            },
            {
                "id": "el-admin-btn",
                "pageId": page_id,
                "name": "主操作",
                "role": "button",
                "docClauseId": "3.4",
                "props": {"text": "新建任务", "background": "#2563eb", "radius": 6},
                "interactions": [
                    {
                        "trigger": "click",
                        "actions": [
                            {"kind": "showToast", "message": "已创建任务（预览）"}
                        ],
                    }
                ],
            },
        ],
        "changes": [
            {
                "id": f"c-{version}",
                "text": "生成探索稿原型（stub · admin）",
                "kind": "生成",
                "scope": "全局 · 1 屏",
                "source": "system",
                "at": "刚刚",
                "by": "系统",
            },
        ],
    }


def build_stub_document(
    need_id: str,
    version: int,
    layout_intent: str = "h5",
) -> dict[str, Any]:
    """Return a valid explore ProtoDocument dict (camelCase keys) with FrameTree."""
    intent = (layout_intent or "h5").strip().lower()
    if intent not in VALID_INTENTS:
        raise ValueError(f"invalid layout_intent: {layout_intent!r}")
    if intent == "admin":
        return _admin_document(need_id, version)
    return _h5_document(need_id, version)
