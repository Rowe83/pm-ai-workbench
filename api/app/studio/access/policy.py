"""Pure access decisions shared by studio reads and writes."""
from dataclasses import dataclass
from typing import Any, FrozenSet


@dataclass(frozen=True)
class Principal:
    actor_id: str
    allowed_biz_line_ids: FrozenSet[str]
    mode: str = 'authenticated'


def _in_scope(principal: Principal, need: Any) -> bool:
    return str(need.biz_line_id) in principal.allowed_biz_line_ids


def can_read_need(principal: Principal, need: Any, stage: str) -> bool:
    return _in_scope(principal, need) and (
        stage != 'draft' or need.owner_id == principal.actor_id
    )


def can_write_need(principal: Principal, need: Any) -> bool:
    return _in_scope(principal, need) and need.owner_id == principal.actor_id
