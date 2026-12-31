"""Tests for built-in LLM single-file HTML prototype generator."""
from __future__ import annotations

import json
import pytest

from app.studio.design import BuiltinPrototypeGenerator, DesignError, extract_html, inspect_html, validate_html


class _FakeGateway:
    def __init__(self, responses: list[str], model: str = "deepseek-chat",
                 finish_reasons: list[str] | None = None):
        self.responses = list(responses)
        self.model = model
        self.calls: list[list[dict]] = []
        self.max_tokens_seen: list[int] = []
        self.finish_reasons = finish_reasons or ["stop"] * len(responses)

    def chat(self, messages, **kwargs):
        self.calls.append(messages)
        self.max_tokens_seen.append(kwargs.get("max_tokens"))
        content = self.responses.pop(0)
        return {"choices": [{"message": {"role": "assistant", "content": content},
                             "finish_reason": self.finish_reasons[len(self.calls) - 1]}]}


_VALID_HTML = (
    "<!DOCTYPE html><html lang='zh-CN'><head><meta charset='utf-8'><title>原型</title></head>"
    "<body><main><h1>会员定级配置</h1><button id='calc'>试算</button></main></body></html>"
)


def test_extract_html_strips_markdown_fence():
    raw = f"下面为您生成：\n```html\n{_VALID_HTML}\n```\n完成。"
    assert extract_html(raw).startswith("<!DOCTYPE html>")
    assert extract_html(raw).endswith("</html>")


def test_builtin_generate_create_and_revise():
    gw = _FakeGateway([f"```html\n{_VALID_HTML}\n```", _VALID_HTML.replace("试算", "打开试算抽屉")])
    gen = BuiltinPrototypeGenerator(gw)
    phases = []

    html1, entry1, manifest1 = gen.generate(
        "帮我画一个会员定级配置原型",
        facts=[{"text": "新客户按净资产定级"}],
        on_progress=lambda p, l: phases.append((p, l)),
    )
    assert entry1 == "index.html"
    assert manifest1["engine"] == "builtin"
    assert manifest1["mode"] == "create"
    assert b"<h1>" in html1
    assert any(p == "running" for p, _ in phases)
    assert any(p == "validating" for p, _ in phases)

    html2, _, manifest2 = gen.generate(
        "把试算改成抽屉",
        previous_html=html1.decode("utf-8"),
    )
    assert manifest2["mode"] == "revise"
    assert "打开试算抽屉" in html2.decode("utf-8")
    second_payload = json.loads(gw.calls[1][-1]["content"])
    assert "previous_html" in second_payload


def test_builtin_auto_repairs_external_dependency():
    bad_html = "<!DOCTYPE html><html><head><script src='https://cdn.example.com/a.js'></script></head><body>hi</body></html>"
    gw = _FakeGateway([bad_html, _VALID_HTML])
    gen = BuiltinPrototypeGenerator(gw)

    html, _, _ = gen.generate("画原型")
    assert len(gw.calls) == 2
    assert "EXTERNAL_DEPENDENCY" in gw.calls[1][-1]["content"]
    assert b"cdn.example.com" not in html


def test_builtin_retry_after_length_truncation_uses_higher_limit():
    truncated = ("<!DOCTYPE html><html><body><script>var rules = []; // 截断在中途")
    gw = _FakeGateway([truncated, _VALID_HTML], finish_reasons=["length", "stop"])
    gen = BuiltinPrototypeGenerator(gw)

    html, _, _ = gen.generate("画一个带试算的原型")
    assert len(gw.calls) == 2
    # 首轮用配置上限，截断后的重写轮必须用更大上限
    assert gw.max_tokens_seen[0] == 8192
    assert gw.max_tokens_seen[1] > 8192
    assert html == _VALID_HTML.encode("utf-8")


def test_builtin_respects_cancellation():
    gw = _FakeGateway([_VALID_HTML])
    gen = BuiltinPrototypeGenerator(gw)
    with pytest.raises(DesignError) as exc:
        gen.generate("画原型", is_canceled=lambda: True)
    assert exc.value.code == "CANCELED"
    assert len(gw.calls) == 0


@pytest.mark.parametrize(
    "html,dep,code",
    [
        (b'<html><script src="https://bad"></script></html>', "0", "EXTERNAL_DEPENDENCY"),
        (b"<html></html>", "1", "EXTERNAL_DEPENDENCY"),
        (b"<html><iframe src='data:text/html,x'></iframe></html>", "0", "UNSUPPORTED_ACTIVE_CONTENT"),
        (b"broken", "0", "INVALID_HTML"),
    ],
)
def test_validate_html_rejects_unsafe_or_malformed(html, dep, code):
    with pytest.raises(DesignError, match=code):
        validate_html(html, dep, 1024)


def test_inspect_html_extracts_visible_text_and_controls():
    html = b"<html><style>.x{}</style><body><h1>Title</h1><input id='asset'><button>Go</button><script>secret()</script></body></html>"
    summary, spec = inspect_html(html, "index.html")
    assert "Title" in summary
    assert "secret" not in summary
    assert len(spec.pages[0]["controls"]) == 2


def test_builtin_wiring_constructs_execute_cleanly():
    from app.config import Settings
    from app.studio.wiring import build_studio_execute

    settings = Settings(
        studio_enabled=True,
        studio_writes_enabled=True,
        studio_od_enabled=True,
    )
    gw = _FakeGateway([_VALID_HTML])
    gen = BuiltinPrototypeGenerator(gw)
    execute = build_studio_execute(
        factory=None,
        gateway=gw,
        design=gen,
        spec=object(),
        settings=settings,
    )
    assert callable(execute)

