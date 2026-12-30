from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.inbox import InboxCreate, InboxItemOut, InboxListOut, InboxPromoteOut
from app.services.inbox_service import (
    EmptyInboxTitle,
    InboxNotFound,
    create_inbox_item,
    list_inbox_payload,
    promote_inbox_item,
    recalculate_inbox_rice,
    serialize_inbox_item,
    tag_inbox_item,
)

router = APIRouter(prefix="/inbox", tags=["inbox"])


@router.get("", response_model=InboxListOut)
def list_inbox(db: Session = Depends(get_db)) -> dict:
    return list_inbox_payload(db)


@router.post("", response_model=InboxItemOut, status_code=201)
def create_inbox(payload: InboxCreate, db: Session = Depends(get_db)) -> dict:
    try:
        item = create_inbox_item(db, payload.title)
    except EmptyInboxTitle as exc:
        raise HTTPException(status_code=400, detail="EMPTY_TITLE") from exc
    return serialize_inbox_item(item)


@router.post("/{item_id}/tag", response_model=InboxItemOut)
def tag_inbox(item_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        item = tag_inbox_item(db, item_id)
    except InboxNotFound as exc:
        raise HTTPException(status_code=404, detail="INBOX_NOT_FOUND") from exc
    return serialize_inbox_item(item)


@router.post("/{item_id}/rice", response_model=InboxItemOut)
def rice_inbox(item_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        item = recalculate_inbox_rice(db, item_id)
    except InboxNotFound as exc:
        raise HTTPException(status_code=404, detail="INBOX_NOT_FOUND") from exc
    return serialize_inbox_item(item)


@router.post("/{item_id}/promote", response_model=InboxPromoteOut)
def promote_inbox(item_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        need_id = promote_inbox_item(db, item_id)
    except InboxNotFound as exc:
        raise HTTPException(status_code=404, detail="INBOX_NOT_FOUND") from exc
    return {"need_id": need_id}
