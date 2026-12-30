from fastapi import APIRouter

from app.api.v1 import (
    ai,
    biz_lines,
    decisions,
    docs,
    inbox,
    library,
    need_messages,
    needs,
    protos,
    space,
    threads,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(biz_lines.router)
api_router.include_router(library.router)
api_router.include_router(ai.router)
api_router.include_router(needs.router)
api_router.include_router(need_messages.router)
api_router.include_router(protos.router)
api_router.include_router(docs.router)
api_router.include_router(decisions.router)
api_router.include_router(threads.router)
api_router.include_router(space.router)
api_router.include_router(inbox.router)
