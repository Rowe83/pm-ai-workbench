"""Extract plain text from uploaded library files."""

from __future__ import annotations

import io
from pathlib import Path


class ParseError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


_TEXT_EXTS = {".txt", ".md", ".markdown"}
_PDF_EXTS = {".pdf"}
_DOCX_EXTS = {".docx"}
_MIN_PDF_CHARS = 20


def _extension(filename: str | None) -> str:
    name = (filename or "").strip().lower()
    return Path(name).suffix


def _decode_text(raw: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8"):
        try:
            text = raw.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise ParseError("INVALID_TEXT_ENCODING", "文本文件须为 UTF-8 编码")
    text = text.strip()
    if not text:
        raise ParseError("EMPTY_FILE", "文件内容为空")
    return text


def _extract_pdf(raw: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise ParseError("PDF_DEPENDENCY_MISSING", "服务未安装 PDF 解析依赖") from exc

    try:
        reader = PdfReader(io.BytesIO(raw))
        parts: list[str] = []
        for page in reader.pages:
            extracted = page.extract_text() or ""
            if extracted.strip():
                parts.append(extracted.strip())
    except Exception as exc:  # noqa: BLE001 — surface as parse error
        raise ParseError("PDF_PARSE_FAILED", "无法解析该 PDF 文件") from exc

    text = "\n\n".join(parts).strip()
    if len(text) < _MIN_PDF_CHARS:
        raise ParseError(
            "PDF_NO_TEXT",
            "未能从 PDF 提取到文本（可能是扫描件，本轮不支持 OCR）",
        )
    return text


def _extract_docx(raw: bytes) -> str:
    try:
        from docx import Document
    except ImportError as exc:
        raise ParseError("DOCX_DEPENDENCY_MISSING", "服务未安装 Word 解析依赖") from exc

    try:
        document = Document(io.BytesIO(raw))
        parts = [para.text.strip() for para in document.paragraphs if para.text.strip()]
    except Exception as exc:  # noqa: BLE001
        raise ParseError("DOCX_PARSE_FAILED", "无法解析该 Word 文件") from exc

    text = "\n\n".join(parts).strip()
    if not text:
        raise ParseError("EMPTY_FILE", "Word 文件没有可提取的正文")
    return text


def extract_text(filename: str | None, raw: bytes) -> str:
    if not raw:
        raise ParseError("EMPTY_FILE", "文件内容为空")

    ext = _extension(filename)
    if ext in _TEXT_EXTS:
        return _decode_text(raw)
    if ext in _PDF_EXTS:
        return _extract_pdf(raw)
    if ext in _DOCX_EXTS:
        return _extract_docx(raw)
    raise ParseError(
        "UNSUPPORTED_FILE_TYPE",
        "仅支持 PDF、TXT、Markdown、Word(.docx)",
    )
