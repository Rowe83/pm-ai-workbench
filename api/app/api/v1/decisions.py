from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.decision import (
    DecisionCreate,
    DecisionOut,
    DecisionPatch,
    DeltaAcceptIn,
    DeltaRejectIn,
)
from app.services.decisions import (
    accept_delta,
    create_decision,
    get_decision_for_need,
    patch_decision,
    reject_delta,
    serialize_decision,
)
from app.studio.access import guards
from app.studio.access.identity import current_principal
from app.studio.access.policy import Principal

router = APIRouter(prefix="/needs/{need_id}/decision", tags=["decisions"])


@router.get("", response_model=DecisionOut)
def get_decision(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_read(db, principal, need_id)
    row = get_decision_for_need(db, need_id)
    if row is None:
        raise HTTPException(status_code=404, detail="DECISION_NOT_FOUND")
    return serialize_decision(row)


@router.post("", response_model=DecisionOut, status_code=201)
def create_need_decision(
    need_id: str,
    payload: DecisionCreate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    need = guards.require_need_write(db, principal, need_id)
    try:
        row = create_decision(
            db,
            need,
            title=payload.title,
            version=payload.version,
            thread_id=payload.thread_id,
            decided=payload.decided,
            rejected=payload.rejected,
            pending=payload.pending,
            sources=payload.sources,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return serialize_decision(row)


@router.patch("", response_model=DecisionOut)
def patch_need_decision(
    need_id: str,
    payload: DecisionPatch,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    need = guards.require_need_write(db, principal, need_id)
    row = get_decision_for_need(db, need_id)
    if row is None:
        raise HTTPException(status_code=404, detail="DECISION_NOT_FOUND")
    data = payload.model_dump(exclude_unset=True)
    row = patch_decision(db, need, row, **data)
    return serialize_decision(row)


@router.post("/accept", response_model=DecisionOut)
def accept_decision_delta(
    need_id: str,
    payload: DeltaAcceptIn,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    need = guards.require_need_write(db, principal, need_id)
    row = get_decision_for_need(db, need_id)
    if row is None:
        row = create_decision(db, need, title=f"{need.name} · 结论")
    if not payload.decided and not payload.pending:
        raise HTTPException(status_code=400, detail="EMPTY_DELTA")
    row = accept_delta(
        db, need, row, decided=payload.decided, pending=payload.pending
    )
    return serialize_decision(row)


@router.post("/reject", response_model=DecisionOut)
def reject_decision_delta(
    need_id: str,
    payload: DeltaRejectIn,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    need = guards.require_need_write(db, principal, need_id)
    row = get_decision_for_need(db, need_id)
    if row is None:
        raise HTTPException(status_code=404, detail="DECISION_NOT_FOUND")
    if not payload.items:
        raise HTTPException(status_code=400, detail="EMPTY_DELTA")
    row = reject_delta(db, need, row, items=payload.items)
    return serialize_decision(row)
