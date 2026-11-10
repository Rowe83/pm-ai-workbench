from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models.biz_line import BizLine, BizLineStatus, UserBizLineGrant
from app.schemas.biz_line import BizLineOut
from app.seed.biz_lines import DEV_USER_ID

router = APIRouter(tags=["biz-lines"])


@router.get("/biz-lines", response_model=List[BizLineOut])
def list_biz_lines(db: Session = Depends(get_db)) -> List[BizLine]:
    """List enabled business-line libraries.

    Dev default: all active lines are visible (grants table exists for later RBAC).
    """
    settings = get_settings()
    stmt = (
        select(BizLine)
        .where(BizLine.status == BizLineStatus.active)
        .order_by(BizLine.sort_order.asc(), BizLine.code.asc())
    )

    if not settings.dev_open_all_biz_lines:
        granted_ids = select(UserBizLineGrant.biz_line_id).where(
            UserBizLineGrant.user_id == DEV_USER_ID
        )
        stmt = stmt.where(BizLine.id.in_(granted_ids))

    return list(db.scalars(stmt).all())
