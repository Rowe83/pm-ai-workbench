"""Launch product entry points without loading repository dotenv files."""
import logging
import os
import runpy
import sys

from app.config import Settings

Settings.model_config["env_file"] = None

mode = sys.argv[1]
if mode == "seed":
    import app.main  # Register the same model metadata as the product API.
    from app.db import Base, SessionLocal, engine
    from app.models.biz_line import BizLine

    Base.metadata.create_all(engine)
    with SessionLocal.begin() as db:
        db.add(BizLine(code="a15_membership", name="A15 合成会员业务"))
elif mode == "worker":
    logging.basicConfig(level=logging.INFO)
    runpy.run_module("app.studio.execution.worker", run_name="__main__")
elif mode == "api":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=int(os.environ["API_PORT"]))
else:
    raise ValueError(mode)
