"""OpenDesignAdapter — 知行到 Open Design daemon 的唯一出站客户端。"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

import httpx

logger = logging.getLogger(__name__)

MAX_CONTEXT_UTF16 = 5000


class OpenDesignAdapterError(RuntimeError):
    def __init__(self, code: str, status: Optional[int] = None, message: str = "") -> None:
        super().__init__(message or code)
        self.code = code
        self.status = status
        self.message = message or code


def js_length(text: str) -> int:
    """与 JS String.prototype.length 一致：BMP 外字符占 2 个码元。"""
    return sum(2 if ord(ch) > 0xFFFF else 1 for ch in text)


class OpenDesignAdapter:
    def __init__(
        self,
        base_url: str,
        transport: Optional[httpx.BaseTransport] = None,
        timeout: float = 15.0,
    ) -> None:
        self.base_url = (base_url or "").rstrip("/")
        self._client = httpx.Client(
            base_url=self.base_url, transport=transport, timeout=timeout
        )

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> OpenDesignAdapter:
        return self

    def __exit__(self, *_exc: object) -> None:
        self.close()

    def configured(self) -> bool:
        return bool(self.base_url)

    def _request(self, method: str, path: str, **kwargs: Any) -> httpx.Response:
        if not self.configured():
            raise OpenDesignAdapterError("OPEN_DESIGN_UNREACHABLE", message="not configured")
        try:
            response = self._client.request(method, path, **kwargs)
        except httpx.HTTPError as exc:
            logger.info("open_design %s %s error=%s", method, path, type(exc).__name__)
            raise OpenDesignAdapterError("OPEN_DESIGN_UNREACHABLE") from exc
        logger.info("open_design %s %s status=%s", method, path, response.status_code)
        if response.status_code >= 400:
            raise OpenDesignAdapterError(
                "OPEN_DESIGN_UPSTREAM_ERROR",
                status=response.status_code,
                message=f"HTTP {response.status_code}",
            )
        return response

    def health(self) -> Dict[str, Any]:
        try:
            response = self._client.get("/api/health")
        except httpx.HTTPError:
            return {"reachable": False, "detail": "unreachable"}
        if response.status_code < 400:
            return {"reachable": True, "detail": "ok"}
        return {"reachable": False, "detail": f"HTTP {response.status_code}"}

    def create_project(
        self,
        project_id: str,
        conversation_id: str,
        name: str,
        custom_instructions: str,
        skip_discovery_brief: bool = True,
    ) -> Dict[str, Any]:
        if js_length(custom_instructions) > MAX_CONTEXT_UTF16:
            raise OpenDesignAdapterError("DESIGN_CONTEXT_TOO_LONG")
        payload = {
            "id": project_id,
            "conversationId": conversation_id,
            "name": name,
            "customInstructions": custom_instructions,
            "skipDiscoveryBrief": skip_discovery_brief,
        }
        response = self._request("POST", "/api/projects", json=payload)
        return response.json()

    def get_project(self, project_id: str) -> Optional[Dict[str, Any]]:
        if not self.configured():
            raise OpenDesignAdapterError("OPEN_DESIGN_UNREACHABLE")
        try:
            response = self._client.get(f"/api/projects/{project_id}")
        except httpx.HTTPError as exc:
            raise OpenDesignAdapterError("OPEN_DESIGN_UNREACHABLE") from exc
        if response.status_code == 404:
            return None
        if response.status_code >= 400:
            raise OpenDesignAdapterError(
                "OPEN_DESIGN_UPSTREAM_ERROR", status=response.status_code
            )
        return response.json()

    def patch_custom_instructions(self, project_id: str, custom_instructions: str) -> None:
        if js_length(custom_instructions) > MAX_CONTEXT_UTF16:
            raise OpenDesignAdapterError("DESIGN_CONTEXT_TOO_LONG")
        self._request(
            "PATCH",
            f"/api/projects/{project_id}",
            json={"customInstructions": custom_instructions},
        )

    def list_files(self, project_id: str) -> List[Dict[str, Any]]:
        response = self._request("GET", f"/api/projects/{project_id}/files")
        body = response.json()
        files = body.get("files") if isinstance(body, dict) else None
        return files if isinstance(files, list) else []

    @staticmethod
    def pick_html_entry(files: List[Dict[str, Any]]) -> Optional[str]:
        for item in files:
            manifest = item.get("artifactManifest")
            if (
                isinstance(manifest, dict)
                and manifest.get("kind") == "html"
                and manifest.get("status") == "complete"
                and isinstance(manifest.get("entry"), str)
            ):
                return manifest["entry"]
        for item in files:
            if item.get("kind") == "html" and isinstance(item.get("name"), str):
                return item["name"]
        return None

    def export_html(self, project_id: str, file_name: str) -> bytes:
        response = self._request(
            "POST",
            f"/api/projects/{project_id}/export/html",
            json={"fileName": file_name},
        )
        return response.content
