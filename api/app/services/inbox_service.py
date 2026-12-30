from __future__ import annotations

import secrets
from typing import List, Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.inbox import InboxItem
from app.models.need import Need

DEFAULT_RICE = "R - · I - · C - · E -"
TAGGED_RICE = "R 5 · I 5 · C 5 · E 5"
SKIP_RICE_TAGS = frozenset({"已打标", "待打标"})


class InboxNotFound(Exception):
    pass


class EmptyInboxTitle(Exception):
    pass


def normalize_title(title: str) -> str:
    return "".join(title.split())


def duplicate_hint_count(items: Sequence[InboxItem]) -> int:
    norms = [normalize_title(item.title) for item in items]
    flagged = set()
    total = len(norms)
    for i in range(total):
        left = norms[i]
        if not left:
            continue
        for j in range(i + 1, total):
            right = norms[j]
            if not right:
                continue
            if left == right or left in right or right in left:
                flagged.add(i)
                flagged.add(j)
    return len(flagged)


def list_inbox_items(db: Session) -> List[InboxItem]:
    stmt = select(InboxItem).order_by(InboxItem.created_at.desc(), InboxItem.id.asc())
    return list(db.scalars(stmt).all())


def next_inbox_id(db: Session) -> str:
    n = 1
    while db.get(InboxItem, f"in{n}") is not None:
        n += 1
    return f"in{n}"


def create_inbox_item(db: Session, title: str) -> InboxItem:
    text = title.strip()
    if not text:
        raise EmptyInboxTitle()
    item = InboxItem(
        id=next_inbox_id(db),
        title=text,
        source="手动录入",
        tag="待打标",
        rice=DEFAULT_RICE,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def get_inbox_item(db: Session, item_id: str) -> InboxItem:
    item = db.get(InboxItem, item_id)
    if item is None:
        raise InboxNotFound()
    return item


def tag_inbox_item(db: Session, item_id: str) -> InboxItem:
    item = get_inbox_item(db, item_id)
    item.tag = "已打标"
    if "-" in item.rice:
        item.rice = TAGGED_RICE
    db.commit()
    db.refresh(item)
    return item


def recalculate_inbox_rice(db: Session, item_id: str) -> InboxItem:
    items = list_inbox_items(db)
    item = get_inbox_item(db, item_id)
    if item.tag in SKIP_RICE_TAGS:
        return item
    index = next((i for i, row in enumerate(items) if row.id == item.id), 0)
    reach = 9 - (index % 5)
    impact = 8 - (index % 4)
    confidence = 4 + (index % 3)
    effort = 2 + (index % 3)
    item.rice = f"R {reach} · I {impact} · C {confidence} · E {effort}"
    db.commit()
    db.refresh(item)
    return item


def _allocate_need_id(db: Session) -> str:
    need_id = f"n_{secrets.token_hex(4)}"
    while db.get(Need, need_id) is not None:
        need_id = f"n_{secrets.token_hex(4)}"
    return need_id


def promote_inbox_item(db: Session, item_id: str) -> str:
    item = get_inbox_item(db, item_id)
    need_id = _allocate_need_id(db)
    need = Need(
        id=need_id,
        name=item.title.strip(),
        owner_id="dev-user",
    )
    db.add(need)
    db.delete(item)
    db.commit()
    return need_id


def serialize_inbox_item(item: InboxItem) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "source": item.source,
        "tag": item.tag,
        "rice": item.rice,
        "detail": item.detail,
        "need_id": item.need_id,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


def list_inbox_payload(db: Session) -> dict:
    items = list_inbox_items(db)
    return {
        "items": [serialize_inbox_item(item) for item in items],
        "total": len(items),
        "duplicate_hint_count": duplicate_hint_count(items),
    }
