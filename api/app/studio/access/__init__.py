from .policy import Principal, can_read_need, can_write_need
from .identity import (  # noqa: F401  旧路由 Depends 入口
    DEV_USER_ID,
    MODE_AUTHENTICATED,
    MODE_SINGLE_USER,
    current_principal,
    resolve_principal,
    trusted_user_id,
)

__all__ = [
    "Principal",
    "can_read_need",
    "can_write_need",
    "DEV_USER_ID",
    "MODE_AUTHENTICATED",
    "MODE_SINGLE_USER",
    "current_principal",
    "resolve_principal",
    "trusted_user_id",
]
