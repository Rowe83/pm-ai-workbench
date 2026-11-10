# PM AI Workbench API

FastAPI modular monolith. Wave K starts here (knowledge library).

## Local

```bash
# from repo root
cp .env.example .env
docker compose up -d db
# Postgres publishes host :5433 (avoids clash with local :5432)

cd api
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp ../.env.example ../.env   # or export DATABASE_URL=...@localhost:5433/...

alembic upgrade head
uvicorn app.main:app --reload --port 8091
# GET http://127.0.0.1:8091/health → {"status":"ok"}
# GET http://127.0.0.1:8091/api/v1/biz-lines → 10 active lines

pytest -q
```

> Tip: if host `:8000` is taken (e.g. local nginx), use another port such as `8091`.

Alembic:

```bash
alembic upgrade head
alembic revision --autogenerate -m "msg"
```
