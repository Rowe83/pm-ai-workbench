from __future__ import annotations

import json

import httpx
import pytest

from app.design.open_design_adapter import (
    OpenDesignAdapter,
    OpenDesignAdapterError,
    js_length,
)


def test_js_length_counts_surrogate_pairs() -> None:
    assert js_length("abc") == 3
    assert js_length("😀") == 2  # 一个 emoji 占 2 个 UTF-16 码元


def test_create_project_payload_and_headers() -> None:
    seen: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["method"] = request.method
        seen["path"] = request.url.path
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"project": {"id": "zx-1"}, "conversationId": "c1"})

    adapter = OpenDesignAdapter(
        base_url="http://od.local",
        transport=httpx.MockTransport(handler),
    )
    body = adapter.create_project("zx-1", "c1", "需求A", "摘要", skip_discovery_brief=True)
    assert body["conversationId"] == "c1"
    assert seen["method"] == "POST" and seen["path"] == "/api/projects"
    assert seen["body"]["id"] == "zx-1"
    assert seen["body"]["conversationId"] == "c1"
    assert seen["body"]["skipDiscoveryBrief"] is True
    assert "pendingPrompt" not in seen["body"]


def test_create_project_rejects_overlong_context() -> None:
    adapter = OpenDesignAdapter(base_url="http://od.local")
    with pytest.raises(OpenDesignAdapterError) as exc:
        adapter.create_project("zx-1", "c1", "需求A", "字" * 5001)
    assert exc.value.code == "DESIGN_CONTEXT_TOO_LONG"


def test_get_project_maps_404_to_none() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": "not found"})

    adapter = OpenDesignAdapter(
        base_url="http://od.local", transport=httpx.MockTransport(handler)
    )
    assert adapter.get_project("zx-404") is None


def test_timeout_raises_unreachable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timeout")

    adapter = OpenDesignAdapter(
        base_url="http://od.local", transport=httpx.MockTransport(handler)
    )
    with pytest.raises(OpenDesignAdapterError) as exc:
        adapter.create_project("zx-1", "c1", "需求A", "摘要")
    assert exc.value.code == "OPEN_DESIGN_UNREACHABLE"


def test_pick_html_entry_prefers_manifest_entry() -> None:
    files = [
        {"name": "notes.md", "kind": "markdown"},
        {
            "name": "weather-display.html",
            "kind": "html",
            "artifactManifest": {"kind": "html", "entry": "weather-display.html", "status": "complete"},
        },
    ]
    assert OpenDesignAdapter.pick_html_entry(files) == "weather-display.html"
    assert OpenDesignAdapter.pick_html_entry([{"name": "a.png", "kind": "image"}]) is None


def test_export_html_posts_file_name() -> None:
    seen: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["path"] = request.url.path
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, content=b"<html>ok</html>", headers={"content-type": "text/html"})

    adapter = OpenDesignAdapter(
        base_url="http://od.local", transport=httpx.MockTransport(handler)
    )
    data = adapter.export_html("zx-1", "weather-display.html")
    assert data == b"<html>ok</html>"
    assert seen["path"] == "/api/projects/zx-1/export/html"
    assert seen["body"] == {"fileName": "weather-display.html"}
