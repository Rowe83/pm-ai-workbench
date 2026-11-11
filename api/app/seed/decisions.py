from __future__ import annotations

from typing import Any, Dict, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.decision import Decision
from app.models.need import Need
from app.services.decisions import sync_need_has_decision

# id, need_id, thread_id, title, version, decided, rejected, pending, sources
DecisionSeed = Tuple[
    str,
    str,
    Optional[str],
    str,
    str,
    list,
    list,
    list,
    list,
]

DECISION_SEEDS: Tuple[DecisionSeed, ...] = (
    (
        "dc1",
        "d1",
        "t1",
        "登录改版 · 结论",
        "v2",
        [
            {
                "text": "保持单页表单，不拆两步",
                "basis": "62% 用户首屏已填完手机号",
                "from": "对话第 3 轮 · 漏斗数据",
            },
            {
                "text": "验证码框在手机号校验通过后才可点击",
                "basis": "当前无效短信占比 18%",
                "from": "对话第 3 轮",
            },
            {
                "text": "错误提示细分为 4 类文案",
                "basis": "与访谈结论一致",
                "from": "共识 · 用户访谈",
            },
        ],
        [
            {
                "text": "拆成两步 + 进度指示器",
                "why": "多一次页面跳转；第二屏流失率无法闭环验证",
            }
        ],
        [
            {
                "text": "连续 5 次验证码错误后是否锁定账号",
                "owner": "你",
                "due": "评审前",
            },
            {
                "text": "错误提示是否带客服入口",
                "owner": "设计",
                "due": "定稿前",
            },
        ],
        [
            {"title": "登录页转化漏斗 · 近 30 天", "level": "L2"},
            {"title": "用户访谈 2026-09（8 人）", "level": "L3"},
            {"title": "支付流程 PRD · 3.2", "level": "L2"},
        ],
    ),
)


def seed_decisions(db: Session) -> int:
    created = 0
    for (
        decision_id,
        need_id,
        thread_id,
        title,
        version,
        decided,
        rejected,
        pending,
        sources,
    ) in DECISION_SEEDS:
        need = db.get(Need, need_id)
        if need is None:
            continue
        existing = db.get(Decision, decision_id)
        values: Dict[str, Any] = {
            "need_id": need_id,
            "thread_id": thread_id,
            "title": title,
            "version": version,
            "decided": decided,
            "rejected": rejected,
            "pending": pending,
            "sources": sources,
        }
        if existing:
            for key, value in values.items():
                setattr(existing, key, value)
            sync_need_has_decision(db, need, existing)
            continue
        row = Decision(id=decision_id, revision=1, **values)
        db.add(row)
        sync_need_has_decision(db, need, row)
        created += 1
    db.commit()
    return created
