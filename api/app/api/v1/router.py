from fastapi import APIRouter

from app.api.v1 import biz_lines, library

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(biz_lines.router)
api_router.include_router(library.router)
