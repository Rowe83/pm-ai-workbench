from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import create_engine

from app.api.v1 import api_router
from app.api.v1.studio_jobs import get_principal
from app.studio.access.identity import current_principal
from app.config import get_settings
from app.db import Base, SessionLocal
import app.models  # noqa: F401  确保建表前所有模型已注册
from app.seed.biz_lines import seed_biz_lines
from app.seed.decisions import seed_decisions
from app.seed.inbox_items import seed_inbox_items
from app.seed.index_library import backfill_library_index
from app.seed.library_items import seed_library_items
from app.seed.needs import seed_needs

settings = get_settings()


def bootstrap_sqlite_dev_db() -> None:
    """开发引导：SQLite 开发库直接建全部表，免去 alembic。

    仅当 database_url 指向 SQLite 且开启 auto_seed（开发模式）时生效；
    生产 Postgres 仍走 alembic upgrade head，不受影响。
    """
    cfg = get_settings()
    if not cfg.auto_seed_biz_lines:
        return
    if not cfg.database_url.startswith("sqlite"):
        return
    engine = create_engine(cfg.database_url)
    Base.metadata.create_all(bind=engine)
    engine.dispose()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    cfg = get_settings()
    if cfg.auto_seed_biz_lines:
        bootstrap_sqlite_dev_db()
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

@app.middleware("http")
async def gate_studio_writes(request: Request, call_next):
    path = request.url.path
    is_studio_write = request.method in {"POST", "PATCH", "DELETE", "PUT"} and path.startswith("/api/v1/studio/")
    is_cancel = path.startswith("/api/v1/studio/jobs/") and path.endswith("/cancel")
    if is_studio_write and not is_cancel:
        cfg = get_settings()
        code = None
        if not cfg.studio_enabled or not cfg.studio_writes_enabled:
            code = "STUDIO_WRITES_DISABLED"
        elif path.endswith("/documents") and not cfg.studio_docs_enabled:
            code = "DOCS_DISABLED"
        elif path.endswith("/reviews") and not cfg.studio_review_enabled:
            code = "REVIEW_DISABLED"
        if code:
            return JSONResponse(status_code=503, content={"detail": {
                "code": code, "message": "当前能力未开放", "retryable": False, "traceId": "",
            }})
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.dependency_overrides[get_principal] = current_principal
app.include_router(api_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
