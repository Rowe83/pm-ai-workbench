from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.need_message import (
    NeedMessageCreate,
    NeedMessageListOut,
    NeedMessageOut,
    NeedMessagePostOut,
)
from app.services.doc_service import ProtoNotFinal
from app.services.need_messages import (
    EmptyContent,
    NeedNotFound,
    list_need_messages,
    post_need_message,
)
from app.services.proto_service import (
    NoDecision,
    ProtoFinal,
    ProtoNotFound,
    ProtoValidate,
)

from app.studio.access import guards
from app.studio.access.identity import current_principal
from app.studio.access.policy import Principal

router = APIRouter(prefix="/needs", tags=["need-messages"])


def _out(row) -> NeedMessageOut:
    return NeedMessageOut.model_validate(row)


@router.get("/{need_id}/messages", response_model=NeedMessageListOut)
def get_messages(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_read(db, principal, need_id)
    try:
        rows = list_need_messages(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    return {"messages": [_out(r) for r in rows]}


@router.post("/{need_id}/messages", response_model=NeedMessagePostOut)
def create_message(
    need_id: str,
    payload: NeedMessageCreate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_write(db, principal, need_id)
    try:
        user, reply = post_need_message(
            db,
            need_id,
            content=payload.content,
            client_command=payload.client_command,
        )
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except EmptyContent as exc:
        raise HTTPException(status_code=422, detail="EMPTY_CONTENT") from exc
    except NoDecision as exc:
        raise HTTPException(status_code=400, detail="NO_DECISION") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    except ProtoValidate as exc:
        raise HTTPException(status_code=422, detail="PROTO_VALIDATE") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoNotFinal as exc:
        raise HTTPException(status_code=400, detail="PROTO_NOT_FINAL") from exc
    return {"messages": [_out(user), _out(reply)]}
