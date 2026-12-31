"""Tests for dedicated discussion and requirement clarification executor."""
from __future__ import annotations

import json

from app.studio.planning.discuss import run_discuss


class _FakeGateway:
    def __init__(self, reply: str):
        self.reply = reply
        self.calls: list[list[dict]] = []

    def chat(self, messages, **kwargs):
        self.calls.append(messages)
        return {"choices": [{"message": {"role": "assistant", "content": self.reply}}]}


def test_run_discuss_passes_knowledge_and_facts():
    gw = _FakeGateway("根据现有会员定级规则，改为净资产将影响新客定级和权益发放。建议确认两个边界。")
    context = {
        "recentMessages": [{"role": "user", "content": "帮我分析定级改净资产的影响"}],
        "facts": [{"text": "存量会员保持原定级"}],
        "pending": ["负净资产处理方式"],
        "rejected": [],
    }
    plan = {"intent": "discuss", "reason": "业务影响咨询"}
    snippets = [{"id": "k1", "title": "会员定级口径说明", "excerpt": "现行按总资产每日T+1计算"}]

    answer = run_discuss(gw, context, plan, "帮我分析定级改净资产的影响", knowledge_snippets=snippets)

    assert "影响新客定级" in answer
    assert len(gw.calls) == 1
    payload = json.loads(gw.calls[0][-1]["content"])
    assert payload["intent"] == "discuss"
    assert payload["confirmed_rules"] == ["存量会员保持原定级"]
    assert payload["knowledge_references"][0]["title"] == "会员定级口径说明"
