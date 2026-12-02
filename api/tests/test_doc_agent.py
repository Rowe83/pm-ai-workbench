from __future__ import annotations

from typing import Any, Iterator

from app.agents.doc_agent import DocAgent, DocAgentInput


class FakeGateway:
    def __init__(self, stream_chunks: list[str], json_replies: list[str]) -> None:
        self._stream_chunks = stream_chunks
        self._json_replies = list(json_replies)
        self.chat_calls = 0

    def chat_stream(self, messages: list[dict[str, str]], **_: Any) -> Iterator[str]:
        yield from self._stream_chunks

    def chat(self, messages: list[dict[str, str]], **_: Any) -> dict[str, Any]:
        self.chat_calls += 1
        text = self._json_replies.pop(0) if self._json_replies else "not json"
        return {"choices": [{"message": {"content": text}}]}


def _inp(decision: dict | None = None) -> DocAgentInput:
    return DocAgentInput(
        decision=decision,
        document={"pages": [], "elements": [], "layoutIntent": "h5"},
    )


def test_stream_markdown_collects_deltas() -> None:
    gw = FakeGateway(["# 需求", "文档"], [])
    seen: list[str] = []
    md = DocAgent.stream_markdown(gw, _inp({"title": "T"}), on_delta=seen.append)
    assert md == "# 需求文档"
    assert seen == ["# 需求", "文档"]


def test_generate_gaps_parses_json() -> None:
    gw = FakeGateway([], ['[{"code":"MISSING_ACCEPTANCE","message":"缺验收标准"}]'])
    gaps = DocAgent.generate_gaps(gw, _inp({"title": "T"}), "# x")
    assert [g.code for g in gaps] == ["MISSING_ACCEPTANCE"]


def test_generate_gaps_self_corrects_once() -> None:
    gw = FakeGateway(
        [],
        ["oops not json", '[{"code":"UNCLEAR_SCOPE","message":"范围不清"}]'],
    )
    gaps = DocAgent.generate_gaps(gw, _inp({"title": "T"}), "# x")
    assert gw.chat_calls == 2
    assert [g.code for g in gaps] == ["UNCLEAR_SCOPE"]


def test_generate_gaps_degrades_after_two_failures() -> None:
    gw = FakeGateway([], ["bad", "still bad"])
    gaps = DocAgent.generate_gaps(gw, _inp({"title": "T"}), "# x")
    assert gw.chat_calls == 2
    assert [g.code for g in gaps] == ["GENERATION_FAILED"]


def test_no_decision_appends_no_decision_link() -> None:
    gw = FakeGateway([], ["[]"])
    gaps = DocAgent.generate_gaps(gw, _inp(None), "# x")
    assert "NO_DECISION_LINK" in [g.code for g in gaps]


def test_degraded_gaps_still_flag_missing_decision() -> None:
    gw = FakeGateway([], ["bad", "still bad"])
    gaps = DocAgent.generate_gaps(gw, _inp(None), "# x")
    codes = [g.code for g in gaps]
    assert "GENERATION_FAILED" in codes
    assert "NO_DECISION_LINK" in codes


def test_model_cannot_emit_code_only_fields() -> None:
    gw = FakeGateway(
        [],
        ['[{"code":"NO_DECISION_LINK","message":"x"},{"code":"UNCLEAR_SCOPE","message":"范围"}]'],
    )
    gaps = DocAgent.generate_gaps(gw, _inp({"title": "T"}), "# x")
    assert [g.code for g in gaps] == ["UNCLEAR_SCOPE"]
