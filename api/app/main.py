from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import api_router
from app.config import get_settings
from app.db import SessionLocal
from app.seed.biz_lines import seed_biz_lines
from app.seed.decisions import seed_decisions
from app.seed.inbox_items import seed_inbox_items
from app.seed.index_library import backfill_library_index
from app.seed.library_items import seed_library_items
from app.seed.needs import seed_needs

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    cfg = get_settings()
    if cfg.auto_seed_biz_lines:
        db = SessionLocal()
        try:
            seed_biz_lines(db)
            seed_library_items(db)
            seed_needs(db)
            seed_inbox_items(db)
            seed_decisions(db)
            backfill_library_index(db)
        except Exception:
            # Tables may be missing before `alembic upgrade head`.
            db.rollback()
        finally:
            db.close()
    yield


app = FastAPI(
    title="PM AI Workbench API",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
