from __future__ import annotations

from typing import Any

VALID_INTENTS = frozenset({"h5", "admin"})

VIEWPORTS: dict[str, dict[str, int]] = {
    "h5": {"w": 375, "h": 600},
    "admin": {"w": 960, "h": 640},
}


def _navbar(
    *,
    node_id: str,
    title: str,
    right_text: str = "说明",
) -> dict[str, Any]:
    return {
        "id": node_id,
        "type": "NavBar",
        "layout": {
            "direction": "row",
            "justify": "between",
            "align": "center",
            "padding": "0 12px",
        },
        "style": {
            "background": "#FFFFFF",
            "borderBottom": "1px solid #EBEDF0",
        },
        "children": [
            {
                "id": f"{node_id}-back",
                "type": "IconButton",
                "props": {"icon": "chevron-left", "ariaLabel": "返回", "size": 20},
            },
            {
                "id": f"{node_id}-title",
                "type": "Text",
                "props": {"text": title, "variant": "navTitle"},
            },
            {
                "id": f"{node_id}-link",
                "type": "TextLink",
                "props": {"text": right_text, "action": "openModal:guide"},
            },
        ],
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
                    "type": "PageShell",
                    "layout": {"direction": "column"},
                    "children": [
                        _navbar(node_id="n-login-nav", title="登录"),
                        {
                            "id": "n-login-body",
                            "type": "Container",
                            "layout": {
                                "direction": "column",
                                "gap": 12,
                                "padding": "0 0 16px",
                            },
                            "children": [
                                {
                                    "id": "n-login-card",
                                    "type": "Card",
                                    "layout": {
                                        "direction": "column",
                                        "gap": 10,
                                        "padding": "14px",
                                        "margin": "12px 16px 0",
                                    },
                                    "style": {
                                        "background": "#FFFFFF",
                                        "borderRadius": "12px",
                                    },
                                    "children": [
                                        {
                                            "id": "n-login-heading",
                                            "type": "Text",
                                            "props": {
                                                "text": "手机号登录",
                                                "variant": "titleMd",
                                            },
                                        },
                                        {
                                            "id": "n-login-desc",
                                            "type": "Text",
                                            "props": {
                                                "text": "请输入手机号完成登录",
                                                "variant": "body",
                                            },
                                        },
                                    ],
                                },
                            ],
                        },
                        {
                            "id": "n-login-footer",
                            "type": "StickyFooter",
                            "layout": {
                                "direction": "column",
                                "padding": "12px 16px",
                            },
                            "style": {
                                "background": "#FFFFFF",
                                "borderTop": "1px solid #EBEDF0",
                            },
                            "children": [
                                {
                                    "id": "n-login-btn",
                                    "type": "Button",
                                    "props": {
                                        "text": "登录",
                                        "variant": "primary",
                                    },
                                },
                            ],
                        },
                        {
                            "id": "n-login-modal",
                            "type": "Modal",
                            "props": {
                                "title": "登录说明",
                                "body": "未注册手机号将自动创建账号",
                                "open": True,
                            },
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
                    "type": "PageShell",
                    "layout": {"direction": "column"},
                    "children": [
                        _navbar(
                            node_id="n-home-nav",
                            title="首页",
                            right_text="帮助",
                        ),
                        {
                            "id": "n-home-tabs",
                            "type": "TabBar",
                            "layout": {
                                "direction": "row",
                                "gap": 4,
                                "margin": "12px 16px 0",
                            },
                            "children": [
                                {
                                    "id": "n-home-tab-todo",
                                    "type": "TabItem",
                                    "props": {"text": "待办", "active": True},
                                },
                                {
                                    "id": "n-home-tab-done",
                                    "type": "TabItem",
                                    "props": {"text": "已办", "active": False},
                                },
                            ],
                        },
                        {
                            "id": "n-home-card",
                            "type": "Card",
                            "layout": {
                                "direction": "column",
                                "gap": 8,
                                "padding": "14px",
                                "margin": "12px 16px",
                            },
                            "style": {
                                "background": "#FFFFFF",
                                "borderRadius": "12px",
                            },
                            "children": [
                                {
                                    "id": "n-home-title",
                                    "type": "Text",
                                    "props": {
                                        "text": "登录后进入首页",
                                        "variant": "titleMd",
                                    },
                                },
                                {
                                    "id": "n-home-meta",
                                    "type": "Grid",
                                    "layout": {
                                        "columns": 2,
                                        "gap": 8,
                                        "marginTop": "8px",
                                    },
                                    "children": [
                                        {
                                            "id": "n-home-kv-1",
                                            "type": "KeyValueItem",
                                            "props": {
                                                "label": "投资者类型",
                                                "value": "专业投资者",
                                            },
                                        },
                                        {
                                            "id": "n-home-kv-2",
                                            "type": "KeyValueItem",
                                            "props": {
                                                "label": "风险等级",
                                                "value": "C3",
                                                "highlight": "warning",
                                            },
                                        },
                                    ],
                                },
                                {
                                    "id": "n-home-agreement",
                                    "type": "AgreementRow",
                                    "props": {
                                        "title": "《产品服务协议》",
                                        "tag": "必读",
                                        "statusText": "待阅读",
                                        "statusTone": "primary",
                                        "action": "openDoc:agreement",
                                    },
                                },
                                {
                                    "id": "n-home-alert",
                                    "type": "AlertBox",
                                    "props": {
                                        "title": "风险提示",
                                        "text": "投资有风险，入市需谨慎",
                                        "icon": "alert-circle",
                                        "tone": "warning",
                                    },
                                },
                                {
                                    "id": "n-home-badge",
                                    "type": "Badge",
                                    "props": {"text": "已认证", "tone": "success"},
                                },
                                {
                                    "id": "n-home-agreements",
                                    "type": "Container",
                                    "layout": {"direction": "column", "gap": "10px"},
                                    "stateVariants": {
                                        "default": {
                                            "children": [
                                                {
                                                    "id": "n-home-agreement-1",
                                                    "type": "AgreementRow",
                                                    "props": {
                                                        "title": "《产品服务协议》",
                                                        "tag": "必读",
                                                        "statusText": "待阅读",
                                                        "statusTone": "primary",
                                                        "action": "openDoc:agreement",
                                                    },
                                                },
                                            ]
                                        },
                                        "empty": {
                                            "children": [
                                                {
                                                    "id": "n-home-empty-banner",
                                                    "type": "StateBanner",
                                                    "props": {
                                                        "icon": "inbox",
                                                        "title": "暂无待办任务",
                                                        "description": "当前没有需要处理的事项",
                                                    },
                                                }
                                            ]
                                        },
                                        "error": {
                                            "children": [
                                                {
                                                    "id": "n-home-error-banner",
                                                    "type": "StateBanner",
                                                    "props": {
                                                        "icon": "alert-circle",
                                                        "title": "加载失败",
                                                        "description": "请检查网络后重试",
                                                        "retryAction": "retry:loadTasks",
                                                    },
                                                }
                                            ]
                                        },
                                        "loading": {
                                            "children": [
                                                {
                                                    "id": "n-home-skel-1",
                                                    "type": "Skeleton",
                                                    "props": {
                                                        "height": "52px",
                                                        "radius": "8px",
                                                    },
                                                },
                                                {
                                                    "id": "n-home-skel-2",
                                                    "type": "Skeleton",
                                                    "props": {
                                                        "height": "52px",
                                                        "radius": "8px",
                                                    },
                                                },
                                            ]
                                        },
                                    },
                                },
                                {
                                    "id": "n-home-list",
                                    "type": "List",
                                    "layout": {"direction": "column", "gap": 0},
                                    "children": [
                                        {
                                            "id": "n-home-item-1",
                                            "type": "ListItem",
                                            "props": {
                                                "title": "我的任务",
                                                "description": "查看待办与进度",
                                                "tag": "常用",
                                            },
                                        },
                                        {
                                            "id": "n-home-item-2",
                                            "type": "ListItem",
                                            "props": {
                                                "title": "返回登录",
                                                "description": "切换账号或重新登录",
                                            },
                                        },
                                    ],
                                },
                            ],
                        },
                        {
                            "id": "n-home-footer",
                            "type": "StickyFooter",
                            "layout": {
                                "direction": "column",
                                "padding": "12px 16px",
                            },
                            "style": {
                                "background": "#FFFFFF",
                                "borderTop": "1px solid #EBEDF0",
                            },
                            "children": [
                                {
                                    "id": "n-home-checkbox",
                                    "type": "CheckboxRow",
                                    "props": {
                                        "checked": False,
                                        "text": "我已阅读并同意相关协议",
                                    },
                                },
                                {
                                    "id": "n-home-btn",
                                    "type": "Button",
                                    "props": {
                                        "text": "继续",
                                        "variant": "primary",
                                        "action": "openModal:guide",
                                    },
                                },
                            ],
                        },
                        {
                            "id": "guide",
                            "type": "Modal",
                            "props": {
                                "title": "使用帮助",
                                "body": "切换顶部工具条可预览加载/空态/错误态；点击链接或按钮可打开本说明。",
                                "open": False,
                            },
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
                "text": "生成探索稿原型（stub · h5 · D2）",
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
                    "type": "PageShell",
                    "layout": {"direction": "column"},
                    "children": [
                        {
                            "id": "n-admin-header",
                            "type": "header",
                            "layout": {
                                "direction": "row",
                                "justify": "between",
                                "align": "center",
                                "padding": "12px 16px",
                            },
                            "children": [
                                {
                                    "id": "n-admin-title",
                                    "type": "Text",
                                    "props": {
                                        "text": "运营中台",
                                        "variant": "titleMd",
                                    },
                                },
                            ],
                        },
                        {
                            "id": "n-admin-body",
                            "type": "Container",
                            "layout": {"direction": "row", "flex": 1, "gap": 0},
                            "children": [
                                {
                                    "id": "n-admin-sidebar",
                                    "type": "sidebar",
                                    "layout": {
                                        "direction": "column",
                                        "padding": "12px",
                                        "gap": 8,
                                    },
                                    "children": [
                                        {
                                            "id": "n-admin-nav",
                                            "type": "Text",
                                            "props": {
                                                "text": "概览 / 配置 / 报表",
                                                "variant": "body",
                                            },
                                        },
                                    ],
                                },
                                {
                                    "id": "n-admin-main",
                                    "type": "main",
                                    "layout": {
                                        "direction": "column",
                                        "padding": "16px",
                                        "gap": 12,
                                        "flex": 1,
                                    },
                                    "children": [
                                        {
                                            "id": "n-admin-card",
                                            "type": "Card",
                                            "layout": {
                                                "direction": "column",
                                                "gap": 10,
                                                "padding": "14px",
                                            },
                                            "style": {
                                                "background": "#FFFFFF",
                                                "borderRadius": "12px",
                                            },
                                            "children": [
                                                {
                                                    "id": "n-admin-heading",
                                                    "type": "Text",
                                                    "props": {
                                                        "text": "今日概览",
                                                        "variant": "titleMd",
                                                    },
                                                },
                                                {
                                                    "id": "n-admin-action",
                                                    "type": "Button",
                                                    "props": {
                                                        "text": "新建任务",
                                                        "variant": "primary",
                                                    },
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
                "text": "生成探索稿原型（stub · admin · D2）",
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
    version: int = 1,
    layout_intent: str = "h5",
) -> dict[str, Any]:
    """Return a valid explore ProtoDocument dict (camelCase keys) with FrameTree."""
    intent = (layout_intent or "h5").strip().lower()
    if intent not in VALID_INTENTS:
        raise ValueError(f"invalid layout_intent: {layout_intent!r}")
    if intent == "admin":
        return _admin_document(need_id, version)
    return _h5_document(need_id, version)
