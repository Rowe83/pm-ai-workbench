"""Polling orchestration without a database transaction or automatic re-submission."""
from __future__ import annotations

import time
from html.parser import HTMLParser
from typing import Callable, Protocol

from .adapter import Binding, DesignError, OpenDesignRunAdapter


class Observer(Protocol):
    def on_progress(self, cursor: str, phase: str, label: str) -> None: ...
    def is_cancellation_requested(self) -> bool: ...


def wait_for_result(adapter: OpenDesignRunAdapter, binding: Binding, run_id: str,
                    observer: Observer, *, timeout: float = 600,
                    sleep: Callable[[float], None] = time.sleep,
                    clock: Callable[[], float] = time.monotonic) -> tuple[bytes, str, dict]:
    deadline = clock() + timeout
    while clock() < deadline:
        if observer.is_cancellation_requested():
            adapter.cancel(run_id)
            # Caller must reconcile the upstream terminal status before unlocking.
            raise DesignError('CANCELED')
        run = adapter.status(run_id)
        if run.get('projectId') not in (None, binding.project_id) or run.get('conversationId') not in (None, binding.conversation_id):
            raise DesignError('UPSTREAM_SCOPE_MISMATCH')
        status = run.get('status')
        if status == 'succeeded':
            return adapter.export(binding, run)
        if status in {'failed', 'canceled'}:
            raise DesignError('CANCELED' if status == 'canceled' else 'DESIGN_FAILED')
        if status not in {'queued', 'running'}:
            raise DesignError('UPSTREAM_UNKNOWN')
        observer.on_progress('', status, '等待设计执行' if status == 'queued' else '正在生成原型')
        sleep(1)
    raise DesignError('UPSTREAM_UNKNOWN')


class DesignService:
    """DesignPort implementation; caller must own and serialize the binding.

    Binding creation, revision checks and historical branching belong to the
    worker/store. A prepared historical binding must be passed explicitly.
    """
    def __init__(self, adapter: OpenDesignRunAdapter, *, agent: str, model: str,
                 provider: dict | None = None, timeout: float = 600,
                 verified_base_artifact_id: str | None = None):
        self.adapter = adapter
        self.agent = agent
        self.model = model
        self.provider = provider
        self.timeout = timeout
        self.verified_base_artifact_id = verified_base_artifact_id

    def design(self, request, observer):
        from hashlib import sha256
        from app.schemas.studio.ports import DesignOutput
        if request.binding is None:
            raise DesignError('BINDING_REQUIRED')
        if request.base_artifact_id is not None and str(request.base_artifact_id) != self.verified_base_artifact_id:
            raise DesignError('BASE_BINDING_UNVERIFIED')
        if observer.is_cancellation_requested():
            raise DesignError('CANCELED')
        message = '\n'.join([request.brief, *request.constraints, request.change_text,
                              'Return a self-contained HTML artifact without external assets.'])
        binding = Binding(request.binding.project_id, request.binding.conversation_id)
        accepted = self.adapter.start(binding, str(request.request_id), message,
                                      self.agent, self.model, self.provider)
        observer.on_accepted(accepted['runId'], accepted['conversationId'], accepted.get('assistantMessageId'))
        data, entry, manifest = wait_for_result(self.adapter, binding, accepted['runId'], observer, timeout=self.timeout)
        summary, interaction = inspect_html(data, entry)
        return DesignOutput(html_bytes=data, entry=entry, content_digest=sha256(data).hexdigest(),
                            manifest=manifest, summary=summary, interaction_spec=interaction,
                            run_id=accepted['runId'], binding=request.binding)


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
                self.controls.append({"tag": tag, "id": attributes.get("id"),
                                      "type": attributes.get("type")})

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
        pages=[{"name": entry, "visibleText": summary, "controls": visible.controls[:100],
                "states": [], "transitions": []}],
        assumptions=["交互状态及业务规则需与可操作原型核验。"],
    )
    return summary, interaction
