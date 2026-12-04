from __future__ import annotations

import re
from typing import List, TypedDict


class ChunkPart(TypedDict):
    content: str
    heading_path: List[str]
    token_estimate: int


_HEADING_RE = re.compile(r"^(#{1,3})\s+(.+?)\s*$")
_SENTENCE_RE = re.compile(r"(?<=[。！？.!?])\s*")


def _token_estimate(text: str) -> int:
    return max(1, len(text) // 4) if text else 0


def _split_oversized(
    text: str,
    heading_path: List[str],
    *,
    max_tokens: int,
    overlap_tokens: int,
) -> List[ChunkPart]:
    estimate = _token_estimate(text)
    if estimate <= max_tokens:
        return [
            {
                "content": text,
                "heading_path": list(heading_path),
                "token_estimate": estimate,
            }
        ]

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    if len(paragraphs) > 1:
        parts: List[ChunkPart] = []
        for para in paragraphs:
            parts.extend(
                _split_oversized(
                    para,
                    heading_path,
                    max_tokens=max_tokens,
                    overlap_tokens=overlap_tokens,
                )
            )
        return parts

    sentences = [s.strip() for s in _SENTENCE_RE.split(text) if s.strip()]
    if len(sentences) <= 1:
        return [
            {
                "content": text,
                "heading_path": list(heading_path),
                "token_estimate": estimate,
            }
        ]

    chunks: List[ChunkPart] = []
    current: List[str] = []
    current_tokens = 0
    overlap_chars = max(0, overlap_tokens * 4)

    for sentence in sentences:
        sent_tokens = _token_estimate(sentence)
        if current and current_tokens + sent_tokens > max_tokens:
            content = "".join(current).strip()
            chunks.append(
                {
                    "content": content,
                    "heading_path": list(heading_path),
                    "token_estimate": _token_estimate(content),
                }
            )
            if overlap_chars and content:
                overlap = content[-overlap_chars:]
                current = [overlap, sentence]
                current_tokens = _token_estimate("".join(current))
            else:
                current = [sentence]
                current_tokens = sent_tokens
        else:
            current.append(sentence)
            current_tokens += sent_tokens

    if current:
        content = "".join(current).strip()
        if content:
            chunks.append(
                {
                    "content": content,
                    "heading_path": list(heading_path),
                    "token_estimate": _token_estimate(content),
                }
            )
    return chunks


def _merge_short_chunks(
    parts: List[ChunkPart],
    *,
    min_tokens: int,
    max_tokens: int,
) -> List[ChunkPart]:
    if not parts:
        return []
    merged: List[ChunkPart] = []
    for part in parts:
        if (
            merged
            and part["token_estimate"] < min_tokens
            and merged[-1]["heading_path"] == part["heading_path"]
            and merged[-1]["token_estimate"] + part["token_estimate"] <= max_tokens
        ):
            content = f"{merged[-1]['content']}\n\n{part['content']}".strip()
            merged[-1] = {
                "content": content,
                "heading_path": list(part["heading_path"]),
                "token_estimate": _token_estimate(content),
            }
        else:
            merged.append(
                {
                    "content": part["content"],
                    "heading_path": list(part["heading_path"]),
                    "token_estimate": part["token_estimate"],
                }
            )
    return merged


def chunk_markdown(
    text: str,
    *,
    max_tokens: int = 640,
    overlap_tokens: int = 96,
    min_tokens: int = 40,
) -> List[ChunkPart]:
    """Split Markdown into title-tree blocks with optional size split."""
    raw = (text or "").strip()
    if not raw:
        return []

    heading_path: List[str] = []
    buffer: List[str] = []
    results: List[ChunkPart] = []

    def flush() -> None:
        nonlocal buffer
        body = "\n\n".join(part for part in buffer if part.strip()).strip()
        buffer = []
        if not body:
            return
        results.extend(
            _split_oversized(
                body,
                heading_path,
                max_tokens=max_tokens,
                overlap_tokens=overlap_tokens,
            )
        )

    paragraph: List[str] = []

    def flush_paragraph() -> None:
        nonlocal paragraph
        if paragraph:
            buffer.append("\n".join(paragraph).strip())
            paragraph = []

    for line in raw.splitlines():
        match = _HEADING_RE.match(line)
        if match:
            flush_paragraph()
            flush()
            level = len(match.group(1))
            title = match.group(2).strip()
            heading_path = heading_path[: level - 1] + [title]
            continue

        if not line.strip():
            flush_paragraph()
            continue

        paragraph.append(line)

    flush_paragraph()
    flush()

    if not results:
        return [
            {
                "content": raw,
                "heading_path": [],
                "token_estimate": _token_estimate(raw),
            }
        ]
    return _merge_short_chunks(
        results, min_tokens=min_tokens, max_tokens=max_tokens
    )
