"""GitLabAdapter — sole read-only GitLab egress for 知行业务空间."""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from urllib.parse import quote

import httpx

logger = logging.getLogger(__name__)


class GitLabAdapterError(RuntimeError):
    def __init__(self, code: str, message: str = "") -> None:
        super().__init__(message or code)
        self.code = code
        self.message = message or code


class GitLabAdapter:
    def __init__(
        self,
        base_url: str,
        token: str,
        transport: Optional[httpx.BaseTransport] = None,
    ) -> None:
        self.base_url = (base_url or "").rstrip("/")
        self.token = token or ""
        headers: Dict[str, str] = {}
        if self.token:
            headers["PRIVATE-TOKEN"] = self.token
        self._client = httpx.Client(
            base_url=self.base_url,
            headers=headers,
            transport=transport,
            timeout=10.0,
        )

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> GitLabAdapter:
        return self

    def __exit__(self, *_exc: object) -> None:
        self.close()

    def configured(self) -> bool:
        return bool(self.base_url and self.token)

    def ping(self) -> Dict[str, Any]:
        if not self.configured():
            return {"reachable": False, "detail": "GitLab is not configured"}
        path = "/api/v4/projects"
        try:
            response = self._client.get(path, params={"per_page": 1})
        except httpx.HTTPError as exc:
            logger.info("gitlab ping path=%s status=error error=%s", path, type(exc).__name__)
            return {"reachable": False, "detail": "unreachable"}
        logger.info("gitlab ping path=%s status=%s", path, response.status_code)
        if response.status_code < 400:
            return {"reachable": True, "detail": "ok"}
        return {"reachable": False, "detail": f"HTTP {response.status_code}"}

    def get_project(self, path: str) -> Dict[str, Any]:
        encoded = quote(path, safe="")
        request_path = f"/api/v4/projects/{encoded}"
        response = self._client.get(request_path)
        logger.info("gitlab get_project path=%s status=%s", request_path, response.status_code)
        response.raise_for_status()
        data = response.json()
        return {
            "id": data["id"],
            "path_with_namespace": data["path_with_namespace"],
            "default_branch": data["default_branch"],
        }

    def get_master_sha(self, path: str) -> str:
        encoded = quote(path, safe="")
        request_path = f"/api/v4/projects/{encoded}/repository/branches/master"
        response = self._client.get(request_path)
        logger.info("gitlab get_master_sha path=%s status=%s", request_path, response.status_code)
        if response.status_code == 404:
            raise GitLabAdapterError("MASTER_MISSING", "master missing")
        response.raise_for_status()
        data = response.json()
        return str(data["commit"]["id"])
