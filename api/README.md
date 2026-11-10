# PM AI Workbench API

FastAPI modular monolith. Wave K starts here (knowledge library).

## Local

```bash
# from repo root
cp .env.example .env
docker compose up -d db

cd api
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

uvicorn app.main:app --reload --port 8000
# GET http://localhost:8000/health → {"status":"ok"}

pytest -q
```

Alembic (after models land in K.1+):

```bash
alembic revision --autogenerate -m "msg"
alembic upgrade head
```
