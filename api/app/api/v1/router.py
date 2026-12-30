from fastapi import APIRouter

from app.api.v1 import (
    ai,
    biz_lines,
    decisions,
    design,
    docs,
    library,
    need_messages,
    needs,
    protos,
    space,
    studio_capabilities,
    studio_jobs,
    studio_queries,
    studio_review,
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
api_router.include_router(design.router)
api_router.include_router(studio_jobs.router)
api_router.include_router(studio_queries.router)
api_router.include_router(studio_review.router)
api_router.include_router(studio_capabilities.router, prefix="/studio")
