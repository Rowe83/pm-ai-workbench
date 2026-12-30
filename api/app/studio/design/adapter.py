"""Server-only Open Design transport. No persistence or implicit retries."""
from __future__ import annotations

import json
from dataclasses import dataclass
from html.parser import HTMLParser
from typing import Any, Iterator
from urllib.parse import quote, urlsplit

import httpx


class DesignError(Exception):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


@dataclass(frozen=True)
class Binding:
    project_id: str
    conversation_id: str


def segment(value: str) -> str:
    if not value or value in {'.', '..'}:
        raise DesignError('INVALID_UPSTREAM_ID')
    return quote(value, safe='')


class _Resources(HTMLParser):
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for key in ('src', 'href', 'action', 'poster', 'data', 'srcset'):
            value = attrs.get(key, '').strip()
            if value and not value.startswith(('#', 'data:')):
                raise DesignError('EXTERNAL_DEPENDENCY')
        if tag in {'iframe', 'object', 'embed', 'base'}:
            raise DesignError('UNSUPPORTED_ACTIVE_CONTENT')


def validate_html(data: bytes, dependencies: str | None, max_bytes: int) -> None:
    if not data or len(data) > max_bytes:
        raise DesignError('ARTIFACT_SIZE_LIMIT')
    if dependencies != '0':
        raise DesignError('EXTERNAL_DEPENDENCY')
    try:
        text = data.decode('utf-8')
    except UnicodeDecodeError as exc:
        raise DesignError('INVALID_HTML') from exc
    if '<html' not in text.lower() or '</html>' not in text.lower():
        raise DesignError('INVALID_HTML')
    _Resources().feed(text)
    # This check is not the preview sandbox. Runtime network isolation is mandatory.


class OpenDesignRunAdapter:
    def __init__(self, client: httpx.Client, *, max_bytes: int = 5 * 1024 * 1024):
        self.client = client
        self.max_bytes = max_bytes

    def _request(self, method: str, path: str, **kwargs) -> httpx.Response:
        try:
            response = self.client.request(method, path, **kwargs)
        except httpx.HTTPError as exc:
            raise DesignError('UPSTREAM_UNKNOWN') from exc
        if response.status_code >= 400:
            raise DesignError('UPSTREAM_AUTH' if response.status_code in (401, 403) else 'UPSTREAM_ERROR')
        return response

    def start(self, binding: Binding, request_id: str, message: str,
              agent: str, model: str, provider: dict | None = None) -> dict:
        if not request_id or not message.strip() or not model:
            raise DesignError('INVALID_RUN_INPUT')
        payload = dict(projectId=binding.project_id, conversationId=binding.conversation_id,
                       clientRequestId=request_id, message=message, agentId=agent, model=model)
        if provider is not None:
            payload['byokProvider'] = provider
        result = self._request('POST', '/api/runs', json=payload).json()
        if not result.get('runId') or result.get('conversationId') != binding.conversation_id:
            raise DesignError('UPSTREAM_SCOPE_MISMATCH')
        return result

    def status(self, run_id: str) -> dict:
        return self._request('GET', '/api/runs/' + segment(run_id)).json()

    def cancel(self, run_id: str) -> dict:
        return self._request('POST', '/api/runs/' + segment(run_id) + '/cancel').json()

    def events(self, run_id: str, after: str = '') -> Iterator[tuple[str, str, dict]]:
        # Event payloads stay private to the adapter; callers map only allowed phases.
        try:
            with self.client.stream('GET', '/api/runs/' + segment(run_id) + '/events', params={'after': after}) as response:
                if response.status_code >= 400:
                    raise DesignError('UPSTREAM_EVENT_ERROR')
                cursor, event, lines = '', 'message', []
                for line in response.iter_lines():
                    if not line:
                        if lines:
                            try:
                                payload = json.loads('\n'.join(lines))
                            except ValueError as exc:
                                raise DesignError('INVALID_EVENT') from exc
                            if not isinstance(payload, dict):
                                raise DesignError('INVALID_EVENT')
                            yield cursor, event, payload
                        cursor, event, lines = '', 'message', []
                    elif not line.startswith(':'):
                        field, _, value = line.partition(':')
                        value = value.removeprefix(' ')
                        if field == 'id': cursor = value
                        elif field == 'event': event = value
                        elif field == 'data': lines.append(value)
        except httpx.HTTPError as exc:
            raise DesignError('UPSTREAM_UNKNOWN') from exc

    def export(self, binding: Binding, run: dict) -> tuple[bytes, str, dict]:
        if run.get('status') != 'succeeded' or run.get('deliverableValid') is not True:
            raise DesignError('NO_DELIVERABLE')
        entry = run.get('deliverableEntryFile')
        if not isinstance(entry, str) or not entry or entry.startswith('/') or '..' in entry.split('/') or urlsplit(entry).scheme:
            raise DesignError('INVALID_ENTRY')
        project = segment(binding.project_id)
        listing = self._request('GET', f'/api/projects/{project}/files').json()
        manifests = [f.get('artifactManifest', {}) for f in listing.get('files', [])]
        # Some releases expose the manifest on the response itself.
        manifests.append(listing.get('artifactManifest', {}))
        manifest = next((m for m in manifests if m.get('status') == 'complete' and m.get('entry') == entry), None)
        if manifest is None:
            raise DesignError('ENTRY_MISMATCH')
        response = self._request('POST', f'/api/projects/{project}/export/html', json={'fileName':entry})
        validate_html(response.content, response.headers.get('X-Open-Design-External-Dependencies'), self.max_bytes)
        return response.content, entry, manifest
