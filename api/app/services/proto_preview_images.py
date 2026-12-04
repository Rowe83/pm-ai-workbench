from __future__ import annotations

import base64
from typing import Any, Mapping, MutableMapping

from app.agents.gateway import get_ai_gateway

_PREVIEW_SIZE = "1024x576"


def _page_prompt(page: Mapping[str, Any], layout_intent: str) -> str:
    name = str(page.get("name") or page.get("id") or "page").strip()
    return (
        f"Minimal flat UI wireframe thumbnail, layout={layout_intent}, "
        f"screen: {name}. No text legibility required."
    )


def _bytes_to_data_url(png_bytes: bytes) -> str:
    encoded = base64.b64encode(png_bytes).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def attach_page_preview_data_urls(document: MutableMapping[str, Any]) -> None:
    """Mutates document['pages'][*] with preview_image_data_url for list thumbnails."""
    pages = document.get("pages")
    if not isinstance(pages, list):
        return
    layout_intent = str(document.get("layoutIntent") or "h5")
    gateway = get_ai_gateway()
    for page in pages:
        if not isinstance(page, MutableMapping):
            continue
        prompt = _page_prompt(page, layout_intent)
        png = gateway.generate_image(prompt, size=_PREVIEW_SIZE)
        page["preview_image_data_url"] = _bytes_to_data_url(png)