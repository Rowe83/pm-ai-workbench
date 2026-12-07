from __future__ import annotations

from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.need import Need
from app.models.need_message import NeedMessage, NeedMessageRole

PROTO_KEYWORDS = ("生成原型", "改原型", "出原型")
FINALIZE_KEYWORDS = ("定稿原型",)
DOC_KEYWORDS = ("出文档", "生成文档")

IDLE_ASSISTANT = "已记下。可用命令：生成原型 / 出文档。"
DOC_FAILED = "出文档失败，请稍后重试。"


def opener_content(need_name: str) -> str:
    return f"已从聊需求挂入 · {need_name}。可聊补充，或点下方命令。"


def parse_need_command(
    content: str, client_command: Optional[str]
) -> Optional[str]:
    if client_command in ("gen_proto", "gen_doc", "finalize_proto"):
        return client_command
    text = (content or "").strip().casefold()
    for kw in FINALIZE_KEYWORDS:
        if kw.casefold() in text:
            return "finalize_proto"
    for kw in PROTO_KEYWORDS:
        if kw.casefold() in text:
            return "gen_proto"
    for kw in DOC_KEYWORDS:
        if kw.casefold() in text:
            return "gen_doc"
    return None


class NeedNotFound(Exception):
    pass


class EmptyContent(Exception):
    pass


def add_attach_opener(db: Session, need: Need) -> NeedMessage:
    row = NeedMessage(
        need_id=need.id,
        role=NeedMessageRole.system,
        content=opener_content(need.name),
        meta=None,
    )
    db.add(row)
    db.flush()
    return row


def list_need_messages(db: Session, need_id: str) -> list[NeedMessage]:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    stmt = (
        select(NeedMessage)
        .where(NeedMessage.need_id == need_id)
        .order_by(NeedMessage.created_at.asc(), NeedMessage.id.asc())
    )
    return list(db.scalars(stmt).all())


def post_need_message(
    db: Session,
    need_id: str,
    *,
    content: str,
    client_command: Optional[str],
) -> tuple[NeedMessage, NeedMessage]:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    text = (content or "").strip()
    if not text:
        raise EmptyContent
    command = parse_need_command(text, client_command)
    user_meta = {"command": command} if command else None
    user = NeedMessage(
        need_id=need_id,
        role=NeedMessageRole.user,
        content=text,
        meta=user_meta,
    )
    if command == "gen_proto":
        from app.services.proto_service import (
            NoDecision,
            ProtoFinal,
            ProtoValidate,
            generate_proto,
        )

        db.add(user)
        db.flush()
        try:
            _, reply = generate_proto(db, need_id)
        except (NoDecision, ProtoFinal, ProtoValidate):
            db.rollback()
            raise
        db.refresh(user)
        return user, reply
    elif command == "finalize_proto":
        from app.services.proto_service import (
            ProtoNotFound,
            ProtoPreflightFailed,
            finalize_proto,
        )

        db.add(user)
        db.flush()
        try:
            _, reply = finalize_proto(db, need_id)
        except ProtoNotFound:
            db.rollback()
            raise
        except ProtoPreflightFailed as exc:
            db.rollback()
            user = NeedMessage(
                need_id=need_id,
                role=NeedMessageRole.user,
                content=text,
                meta=user_meta,
            )
            reply = NeedMessage(
                need_id=need_id,
                role=NeedMessageRole.system,
                content=(
                    f"定稿未通过：存在 {len(exc.result.errors)} 个阻断问题，"
                    "请先在画布修复后再定稿。"
                ),
                meta={"command": "finalize_proto", "preflightFailed": True},
            )
            db.add(user)
            db.add(reply)
            db.commit()
            db.refresh(user)
            db.refresh(reply)
            return user, reply
        if reply is None:
            reply = NeedMessage(
                need_id=need_id,
                role=NeedMessageRole.system,
                content="原型已定稿。",
                meta={"command": "finalize_proto"},
            )
            db.add(reply)
            db.commit()
        db.refresh(user)
        db.refresh(reply)
        return user, reply
    elif command == "gen_doc":
        from app.services.doc_service import (
            DocGenerationFailed,
            ProtoNotFinal,
            generate_doc,
        )
        from app.services.proto_service import ProtoNotFound

        db.add(user)
        db.flush()
        try:
            reply, _gaps = generate_doc(db, need_id)
        except (ProtoNotFound, ProtoNotFinal):
            db.rollback()
            raise
        except DocGenerationFailed:
            db.rollback()
            user = NeedMessage(
                need_id=need_id,
                role=NeedMessageRole.user,
                content=text,
                meta=user_meta,
            )
            reply = NeedMessage(
                need_id=need_id,
                role=NeedMessageRole.system,
                content=DOC_FAILED,
                meta={"command": "gen_doc", "docGenerationFailed": True},
            )
            db.add(user)
            db.add(reply)
            db.commit()
        db.refresh(user)
        db.refresh(reply)
        return user, reply
    else:
        reply = NeedMessage(
            need_id=need_id,
            role=NeedMessageRole.assistant,
            content=IDLE_ASSISTANT,
            meta=None,
        )
    db.add(user)
    db.add(reply)
    db.commit()
    db.refresh(user)
    db.refresh(reply)
    return user, reply