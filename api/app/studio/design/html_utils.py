"""Self-contained HTML validation and visible-content inspection for Studio prototypes."""
from __future__ import annotations

from html.parser import HTMLParser


class DesignError(Exception):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


class _Resources(HTMLParser):
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for key in ("src", "href", "action", "poster", "data", "srcset"):
            value = attrs.get(key, "").strip()
            if value and not value.startswith(("#", "data:")):
                raise DesignError("EXTERNAL_DEPENDENCY")
        if tag in {"iframe", "object", "embed", "base"}:
            raise DesignError("UNSUPPORTED_ACTIVE_CONTENT")


def validate_html(data: bytes, dependencies: str | None, max_bytes: int) -> None:
    if not data or len(data) > max_bytes:
        raise DesignError("ARTIFACT_SIZE_LIMIT")
    if dependencies != "0":
        raise DesignError("EXTERNAL_DEPENDENCY")
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise DesignError("INVALID_HTML") from exc
    if "<html" not in text.lower() or "</html>" not in text.lower():
        raise DesignError("INVALID_HTML")
    _Resources().feed(text)
    # This check is not the preview sandbox. Runtime network isolation is mandatory.


def inspect_html(data: bytes, entry: str):
    """从已核验的 HTML 中提取可见文字和控件，供规格生成引用。"""
    from app.schemas.studio.ports import InteractionSpec

    class Visible(HTMLParser):
        def __init__(self):
            super().__init__()
            self.hidden = 0
            self.text = []
            self.controls = []

        def handle_starttag(self, tag, attrs):
            if tag in {"script", "style"}:
                self.hidden += 1
            if not self.hidden and tag in {"input", "select", "button", "textarea"}:
                attributes = dict(attrs)
                self.controls.append(
                    {"tag": tag, "id": attributes.get("id"), "type": attributes.get("type")}
                )

        def handle_endtag(self, tag):
            if tag in {"script", "style"}:
                self.hidden = max(0, self.hidden - 1)

        def handle_data(self, text):
            if not self.hidden and text.strip():
                self.text.append(text.strip())

    visible = Visible()
    visible.feed(data.decode("utf-8"))
    summary = " ".join(visible.text)[:4000]
    interaction = InteractionSpec(
        pages=[
            {
                "name": entry,
                "visibleText": summary,
                "controls": visible.controls[:100],
                "states": [],
                "transitions": [],
            }
        ],
        assumptions=["交互状态及业务规则需与可操作原型核验。"],
    )
    return summary, interaction
