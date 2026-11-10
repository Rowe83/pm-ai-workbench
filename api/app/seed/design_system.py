"""Singleton design-system snapshot for GET /library/design-system (P0 read-only)."""

from __future__ import annotations

DESIGN_SYSTEM = {
    "id": "ds-huacai-v3",
    "name": "华彩会员 v3 · 设计系统",
    "version": "v3.2",
    "source": "蓝湖 · 设计规范库",
    "owner": "设计中心 · 杨烨宇",
    "updated_at": "2026-09-12",
    "sync": "2 小时前",
    "colors": [
        {"name": "品牌主色", "value": "#5b5bea"},
        {"name": "成功", "value": "#25a97a"},
        {"name": "警示", "value": "#b8801c"},
        {"name": "危险", "value": "#e05252"},
    ],
    "fonts": [
        {"name": "标题 H1", "value": "20 / 600"},
        {"name": "标题 H2", "value": "16 / 600"},
        {"name": "正文", "value": "13 / 400"},
        {"name": "辅助", "value": "11 / 400"},
    ],
    "tokens": [
        {"key": "圆角", "value": "9px（按钮 / 输入框统一）"},
        {"key": "间距", "value": "8pt 栅格"},
        {"key": "阴影", "value": "0 1px 2px rgba(20,26,32,.05)"},
    ],
    "components": [
        "按钮（默认/悬停/按下/禁用）",
        "输入框（含错误态）",
        "验证码倒计时",
        "卡片",
        "弹层",
        "Toast",
        "标签",
    ],
    "rules": [
        "一屏只允许一个主按钮，其余一律描边",
        "主色只用于主操作与选中态，不做装饰",
        "错误提示用「危险色 + 具体原因」，禁止只说「操作失败」",
    ],
    "usage": {"needs": 3, "protos": 5},
}


CONNECTOR_STATUS = {
    "name": "飞书（私有化）",
    "status": "degraded",
    "ok": False,
    "detail": "上次同步失败：应用权限范围变更",
    "last_sync": "3 分钟前",
    "interval": "3 min",
    "scope": "产品空间 · 多维表格（3 张）",
}
