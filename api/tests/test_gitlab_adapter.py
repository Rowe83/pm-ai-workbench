from __future__ import annotations

import httpx
import pytest

from app.space.gitlab_adapter import GitLabAdapter, GitLabAdapterError


def test_unconfigured_adapter_is_not_configured() -> None:
    adapter = GitLabAdapter(base_url="", token="")
    assert adapter.configured() is False
    ping = adapter.ping()
    assert ping["reachable"] is False
    assert "token" not in ping["detail"].lower()


def test_master_missing_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/repository/branches/master"):
            return httpx.Response(404, json={"message": "404 Branch Not Found"})
        return httpx.Response(200, json={"id": 1, "path_with_namespace": "g/r", "default_branch": "main"})

    adapter = GitLabAdapter(
        base_url="https://gitlab.example",
        token="secret-token",
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(GitLabAdapterError) as exc:
        adapter.get_master_sha("g/r")
    assert exc.value.code == "MASTER_MISSING"
