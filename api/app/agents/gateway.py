"""AiGatewayAdapter — sole LLM egress for Agents/Services.

Modes:
  - stub (default / CI): deterministic OpenAI-compatible JSON, no network
  - live: POST {base_url}/v1/chat/completions with env api_key/model

Switching to a self-hosted LiteLLM Proxy later only requires changing
`PM_AI_GATEWAY_BASE_URL` (and auth); Agent code stays unchanged.
"""

from __future__ import annotations

import time
from functools import lru_cache
from typing import Any, Dict, List, Optional

import httpx

from app.config import Settings, get_settings


class AiGatewayError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


class AiGatewayAdapter:
    def __init__(self, settings: Optional[Settings] = None):
        self.settings = settings or get_settings()

    @property
    def mode(self) -> str:
        return (self.settings.pm_ai_gateway_mode or "stub").strip().lower()

    @property
    def model(self) -> str:
        return self.settings.pm_ai_gateway_model or "stub-model"

    def status(self) -> Dict[str, Any]:
        return {
            "mode": self.mode,
            "model": self.model,
            "base_url_configured": bool(self.settings.pm_ai_gateway_base_url),
            # Never expose the API key.
            "has_api_key": bool(self.settings.pm_ai_gateway_api_key),
        }

    def chat(
        self,
        messages: List[Dict[str, str]],
        *,
        model: Optional[str] = None,
        temperature: float = 0.2,
        max_tokens: int = 512,
    ) -> Dict[str, Any]:
        if not messages:
            raise AiGatewayError("EMPTY_MESSAGES", "messages must not be empty")
        if self.mode == "stub":
            return self._stub_chat(messages, model=model or self.model)
        return self._live_chat(
            messages,
            model=model or self.model,
            temperature=temperature,
            max_tokens=max_tokens,
        )

    def ping(self) -> Dict[str, Any]:
        started = time.perf_counter()
        if self.mode == "stub":
            reply = self.chat(
                [{"role": "user", "content": "ping"}],
                model=self.model,
            )
            latency_ms = int((time.perf_counter() - started) * 1000)
            content = reply["choices"][0]["message"]["content"]
            return {
                "ok": True,
                "mode": "stub",
                "model": self.model,
                "latency_ms": latency_ms,
                "detail": content,
            }

        if not self.settings.pm_ai_gateway_base_url:
            raise AiGatewayError(
                "GATEWAY_NOT_CONFIGURED",
                "live mode requires PM_AI_GATEWAY_BASE_URL",
            )
        reply = self.chat(
            [{"role": "user", "content": "ping"}],
            model=self.model,
            max_tokens=16,
        )
        latency_ms = int((time.perf_counter() - started) * 1000)
        content = (
            reply.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
        )
        return {
            "ok": True,
            "mode": "live",
            "model": self.model,
            "latency_ms": latency_ms,
            "detail": (content or "pong")[:120],
        }

    def _stub_chat(
        self, messages: List[Dict[str, str]], *, model: str
    ) -> Dict[str, Any]:
        last = messages[-1].get("content", "")
        text = f"[stub:{model}] {last}".strip()
        return {
            "id": "chatcmpl-stub",
            "object": "chat.completion",
            "model": model,
            "choices": [
                {
                    "index": 0,
                    "finish_reason": "stop",
                    "message": {"role": "assistant", "content": text},
                }
            ],
            "usage": {
                "prompt_tokens": max(len(last) // 4, 1),
                "completion_tokens": max(len(text) // 4, 1),
                "total_tokens": max(len(last + text) // 4, 2),
            },
        }

    def _live_chat(
        self,
        messages: List[Dict[str, str]],
        *,
        model: str,
        temperature: float,
        max_tokens: int,
    ) -> Dict[str, Any]:
        base = (self.settings.pm_ai_gateway_base_url or "").rstrip("/")
        if not base:
            raise AiGatewayError(
                "GATEWAY_NOT_CONFIGURED",
                "live mode requires PM_AI_GATEWAY_BASE_URL",
            )
        if not model:
            raise AiGatewayError(
                "GATEWAY_MODEL_REQUIRED",
                "live mode requires PM_AI_GATEWAY_MODEL",
            )

        url = f"{base}/v1/chat/completions"
        headers = {"Content-Type": "application/json"}
        key = self.settings.pm_ai_gateway_api_key
        if key:
            headers["Authorization"] = f"Bearer {key}"

        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        try:
            with httpx.Client(timeout=30.0) as client:
                response = client.post(url, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            raise AiGatewayError("GATEWAY_NETWORK", str(exc)) from exc

        if response.status_code >= 400:
            raise AiGatewayError(
                "GATEWAY_HTTP",
                f"{response.status_code}: {response.text[:300]}",
            )
        data = response.json()
        if not isinstance(data, dict):
            raise AiGatewayError("GATEWAY_BAD_RESPONSE", "expected JSON object")
        return data


@lru_cache
def get_ai_gateway() -> AiGatewayAdapter:
    return AiGatewayAdapter()
