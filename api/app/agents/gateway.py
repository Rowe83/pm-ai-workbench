"""AiGatewayAdapter — sole LLM egress for Agents/Services.

Modes:
  - stub (default / CI): deterministic OpenAI-compatible JSON, no network
  - live: POST {base_url}/v1/chat/completions with env api_key/model

Also exposes `embed` / `rerank` for knowledge retrieval (stub + live).

Switching to a self-hosted LiteLLM Proxy later only requires changing
`PM_AI_GATEWAY_BASE_URL` (and auth); Agent code stays unchanged.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import json
import math
import re
import time
from functools import lru_cache
from typing import Any, Dict, Iterator, List, Optional

import httpx

from app.config import Settings, get_settings

_TOKEN_RE = re.compile(r"[\u4e00-\u9fff]+|[A-Za-z0-9_]+")
_STUB_STREAM_CHUNK_SIZE = 12
_SSE_DONE = object()
_STUB_PLACEHOLDER_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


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

    @property
    def embed_model(self) -> str:
        return self.settings.pm_ai_embed_model or self.model or "stub-embed"

    @property
    def embed_dim(self) -> int:
        return int(self.settings.pm_ai_embed_dim)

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

    def chat_stream(
        self,
        messages: List[Dict[str, str]],
        *,
        model: Optional[str] = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> Iterator[str]:
        """Stream assistant text deltas. Validation happens eagerly (at call time)."""
        if not messages:
            raise AiGatewayError("EMPTY_MESSAGES", "messages must not be empty")
        resolved_model = model or self.model
        if self.mode == "stub":
            return self._stub_chat_stream(messages, model=resolved_model)
        return self._live_chat_stream(
            messages,
            model=resolved_model,
            temperature=temperature,
            max_tokens=max_tokens,
        )

    def embed(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []
        if self.mode == "stub":
            return [self._stub_embed_one(text) for text in texts]
        return self._live_embed(texts)

    def rerank(self, query: str, documents: List[str]) -> List[Dict[str, Any]]:
        if not documents:
            return []
        if self.mode == "stub":
            return self._stub_rerank(query, documents)
        return self._live_rerank(query, documents)

    def generate_image(self, prompt: str, *, size: str = "1024x576") -> bytes:
        if not (prompt or "").strip():
            raise AiGatewayError("EMPTY_PROMPT", "prompt must not be empty")
        if self.mode == "stub" or not self._image_configured():
            return _STUB_PLACEHOLDER_PNG
        try:
            return self._live_generate_image(prompt.strip(), size=size)
        except AiGatewayError:
            return _STUB_PLACEHOLDER_PNG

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
        headers = self._auth_headers(self.settings.pm_ai_gateway_api_key)
        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        data = self._post_json(
            url, payload, headers, error_code="GATEWAY_HTTP",
            timeout=float(self.settings.pm_ai_chat_timeout_seconds),
        )
        if not isinstance(data, dict):
            raise AiGatewayError("GATEWAY_BAD_RESPONSE", "expected JSON object")
        return data

    def _stub_chat_stream(
        self, messages: List[Dict[str, str]], *, model: str
    ) -> Iterator[str]:
        reply = self._stub_chat(messages, model=model)
        text = reply["choices"][0]["message"]["content"]
        for start in range(0, len(text), _STUB_STREAM_CHUNK_SIZE):
            chunk = text[start : start + _STUB_STREAM_CHUNK_SIZE]
            if chunk:
                yield chunk

    def _live_chat_stream(
        self,
        messages: List[Dict[str, str]],
        *,
        model: str,
        temperature: float,
        max_tokens: int,
    ) -> Iterator[str]:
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
        headers = self._auth_headers(self.settings.pm_ai_gateway_api_key)
        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
        }
        try:
            with httpx.Client(timeout=httpx.Timeout(
                    float(self.settings.pm_ai_chat_timeout_seconds), connect=10.0
                )) as client:
                with client.stream(
                    "POST", url, json=payload, headers=headers
                ) as response:
                    if response.status_code >= 400:
                        body = response.read().decode("utf-8", errors="replace")
                        raise AiGatewayError(
                            "GATEWAY_HTTP",
                            f"{response.status_code}: {body[:300]}",
                        )
                    for line in response.iter_lines():
                        delta = self._parse_sse_delta(line)
                        if delta is _SSE_DONE:
                            return
                        if delta:
                            yield delta  # type: ignore[misc]
        except httpx.HTTPError as exc:
            raise AiGatewayError("GATEWAY_NETWORK", str(exc)) from exc

    @staticmethod
    def _parse_sse_delta(line: str) -> Any:
        """Return delta text, `_SSE_DONE` on [DONE], or None to skip the line."""
        stripped = line.strip()
        if not stripped or stripped.startswith(":"):
            return None
        if not stripped.startswith("data:"):
            return None
        data = stripped[len("data:") :].strip()
        if data == "[DONE]":
            return _SSE_DONE
        try:
            event = json.loads(data)
        except ValueError as exc:
            raise AiGatewayError(
                "GATEWAY_BAD_RESPONSE", "invalid SSE JSON chunk"
            ) from exc
        if not isinstance(event, dict):
            raise AiGatewayError("GATEWAY_BAD_RESPONSE", "SSE chunk must be object")
        if isinstance(event.get("error"), dict):
            message = str(event["error"].get("message", "stream error"))
            raise AiGatewayError("GATEWAY_HTTP", message[:300])
        choices = event.get("choices")
        if not isinstance(choices, list) or not choices:
            return None
        first = choices[0]
        if not isinstance(first, dict):
            return None
        delta = first.get("delta")
        if not isinstance(delta, dict):
            return None
        content = delta.get("content")
        return content if isinstance(content, str) and content else None

    def _stub_embed_one(self, text: str) -> List[float]:
        dim = self.embed_dim
        seed = hashlib.sha256(text.encode("utf-8")).digest()
        values: List[float] = []
        counter = 0
        while len(values) < dim:
            block = hashlib.sha256(seed + counter.to_bytes(4, "big")).digest()
            for offset in range(0, len(block), 4):
                if len(values) >= dim:
                    break
                raw = int.from_bytes(block[offset : offset + 4], "big")
                values.append((raw / 0xFFFFFFFF) * 2.0 - 1.0)
            counter += 1
        norm = math.sqrt(sum(v * v for v in values)) or 1.0
        return [v / norm for v in values]

    @staticmethod
    def _lexical_tokens(text: str) -> set[str]:
        tokens: set[str] = set()
        for part in _TOKEN_RE.findall(text or ""):
            if re.fullmatch(r"[\u4e00-\u9fff]+", part):
                if len(part) == 1:
                    tokens.add(part)
                else:
                    for index in range(len(part) - 1):
                        tokens.add(part[index : index + 2])
            else:
                tokens.add(part.lower())
        return tokens

    def _stub_rerank(
        self, query: str, documents: List[str]
    ) -> List[Dict[str, Any]]:
        query_tokens = self._lexical_tokens(query)
        scored: List[Dict[str, Any]] = []
        for index, document in enumerate(documents):
            doc_tokens = self._lexical_tokens(document)
            if not query_tokens:
                score = 0.0
            else:
                score = len(query_tokens & doc_tokens) / len(query_tokens)
            scored.append({"index": index, "score": float(score)})
        scored.sort(key=lambda row: (-row["score"], row["index"]))
        return scored

    def _embed_endpoint(self) -> tuple[str, str, str]:
        base = (
            self.settings.pm_ai_embed_base_url
            or self.settings.pm_ai_gateway_base_url
            or ""
        ).rstrip("/")
        if not base:
            raise AiGatewayError(
                "GATEWAY_NOT_CONFIGURED",
                "live embed requires PM_AI_EMBED_BASE_URL or PM_AI_GATEWAY_BASE_URL",
            )
        path = self.settings.pm_ai_embed_path or "/v1/embeddings"
        if not path.startswith("/"):
            path = f"/{path}"
        key = (
            self.settings.pm_ai_embed_api_key
            or self.settings.pm_ai_gateway_api_key
            or ""
        )
        return f"{base}{path}", self.embed_model, key

    def _image_configured(self) -> bool:
        return bool(
            (self.settings.pm_ai_image_base_url or "").strip()
            and (self.settings.pm_ai_image_model or "").strip()
        )

    def _image_endpoint(self) -> tuple[str, str, str]:
        base = (self.settings.pm_ai_image_base_url or "").rstrip("/")
        if not base:
            raise AiGatewayError(
                "GATEWAY_NOT_CONFIGURED",
                "live image requires PM_AI_IMAGE_BASE_URL",
            )
        path = self.settings.pm_ai_image_path or "/v1/images/generations"
        if not path.startswith("/"):
            path = f"/{path}"
        model = (self.settings.pm_ai_image_model or "").strip()
        if not model:
            raise AiGatewayError(
                "GATEWAY_MODEL_REQUIRED",
                "live image requires PM_AI_IMAGE_MODEL",
            )
        key = (
            self.settings.pm_ai_image_api_key
            or self.settings.pm_ai_gateway_api_key
            or ""
        )
        return f"{base}{path}", model, key

    def _live_generate_image(self, prompt: str, *, size: str) -> bytes:
        url, model, key = self._image_endpoint()
        data = self._post_json(
            url,
            {
                "model": model,
                "prompt": prompt,
                "size": size,
                "response_format": "b64_json",
            },
            self._auth_headers(key),
            error_code="GATEWAY_IMAGE",
        )
        if not isinstance(data, dict):
            raise AiGatewayError("GATEWAY_BAD_RESPONSE", "expected JSON object")
        rows = data.get("data")
        if not isinstance(rows, list) or not rows:
            raise AiGatewayError("GATEWAY_BAD_RESPONSE", "image response missing data[]")
        first = rows[0]
        if not isinstance(first, dict):
            raise AiGatewayError("GATEWAY_BAD_RESPONSE", "invalid image row")
        encoded = first.get("b64_json")
        if not isinstance(encoded, str) or not encoded.strip():
            raise AiGatewayError(
                "GATEWAY_BAD_RESPONSE", "image row missing b64_json"
            )
        try:
            return base64.b64decode(encoded, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise AiGatewayError(
                "GATEWAY_BAD_RESPONSE", "invalid b64_json payload"
            ) from exc

    def _rerank_endpoint(self) -> tuple[str, str]:
        base = (
            self.settings.pm_ai_rerank_base_url
            or self.settings.pm_ai_gateway_base_url
            or ""
        ).rstrip("/")
        if not base:
            raise AiGatewayError(
                "GATEWAY_NOT_CONFIGURED",
                "live rerank requires PM_AI_RERANK_BASE_URL or PM_AI_GATEWAY_BASE_URL",
            )
        path = self.settings.pm_ai_rerank_path or "/v1/rerank"
        if not path.startswith("/"):
            path = f"/{path}"
        key = (
            self.settings.pm_ai_rerank_api_key
            or self.settings.pm_ai_gateway_api_key
            or ""
        )
        return f"{base}{path}", key

    @staticmethod
    def _auth_headers(api_key: str) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        return headers

    def _post_json(
        self,
        url: str,
        payload: Dict[str, Any],
        headers: Dict[str, str],
        *,
        error_code: str,
        timeout: float = 30.0,
    ) -> Any:
        try:
            with httpx.Client(timeout=timeout) as client:
                response = client.post(url, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            raise AiGatewayError("GATEWAY_NETWORK", str(exc)) from exc
        if response.status_code >= 400:
            raise AiGatewayError(
                error_code,
                f"{response.status_code}: {response.text[:300]}",
            )
        try:
            return response.json()
        except ValueError as exc:
            raise AiGatewayError("GATEWAY_BAD_RESPONSE", "expected JSON") from exc

    def _fit_dim(self, vector: List[float]) -> List[float]:
        dim = self.embed_dim
        if len(vector) == dim:
            return [float(v) for v in vector]
        if len(vector) > dim:
            return [float(v) for v in vector[:dim]]
        return [float(v) for v in vector] + [0.0] * (dim - len(vector))

    def _live_embed(self, texts: List[str]) -> List[List[float]]:
        url, model, key = self._embed_endpoint()
        if not model:
            raise AiGatewayError(
                "GATEWAY_MODEL_REQUIRED",
                "live embed requires PM_AI_EMBED_MODEL or PM_AI_GATEWAY_MODEL",
            )
        data = self._post_json(
            url,
            {"model": model, "input": texts},
            self._auth_headers(key),
            error_code="GATEWAY_EMBED",
        )
        rows = data.get("data") if isinstance(data, dict) else None
        if not isinstance(rows, list) or len(rows) != len(texts):
            raise AiGatewayError(
                "GATEWAY_BAD_RESPONSE",
                "embed response missing data[] matching input length",
            )
        ordered = sorted(
            rows,
            key=lambda row: int(row.get("index", 0))
            if isinstance(row, dict)
            else 0,
        )
        vectors: List[List[float]] = []
        for row in ordered:
            if not isinstance(row, dict) or "embedding" not in row:
                raise AiGatewayError(
                    "GATEWAY_BAD_RESPONSE", "embed row missing embedding"
                )
            embedding = row["embedding"]
            if not isinstance(embedding, list):
                raise AiGatewayError(
                    "GATEWAY_BAD_RESPONSE", "embedding must be a list"
                )
            vectors.append(self._fit_dim(embedding))
        return vectors

    def _live_rerank(
        self, query: str, documents: List[str]
    ) -> List[Dict[str, Any]]:
        url, key = self._rerank_endpoint()
        data = self._post_json(
            url,
            {"query": query, "documents": documents},
            self._auth_headers(key),
            error_code="GATEWAY_RERANK",
        )
        rows = None
        if isinstance(data, dict):
            rows = data.get("results")
            if rows is None:
                rows = data.get("data")
        if not isinstance(rows, list):
            raise AiGatewayError(
                "GATEWAY_BAD_RESPONSE", "rerank response missing results/data"
            )

        scored: List[Dict[str, Any]] = []
        for fallback_index, row in enumerate(rows):
            if not isinstance(row, dict):
                continue
            index = row.get("index", fallback_index)
            score = row.get("relevance_score", row.get("score", 0.0))
            try:
                scored.append(
                    {"index": int(index), "score": float(score)}
                )
            except (TypeError, ValueError) as exc:
                raise AiGatewayError(
                    "GATEWAY_BAD_RESPONSE", "invalid rerank row"
                ) from exc
        if not scored:
            raise AiGatewayError(
                "GATEWAY_BAD_RESPONSE", "rerank returned no scored rows"
            )
        scored.sort(key=lambda row: (-row["score"], row["index"]))
        return scored


@lru_cache
def get_ai_gateway() -> AiGatewayAdapter:
    return AiGatewayAdapter()
