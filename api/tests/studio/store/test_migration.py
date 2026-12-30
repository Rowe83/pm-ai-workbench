import importlib.util
from pathlib import Path
from sqlalchemy import create_engine, inspect
from alembic.migration import MigrationContext
from alembic.operations import Operations
from app.db import Base
import app.models


def test_additive_migration_roundtrip():
    engine=create_engine('sqlite://')
    legacy=[t for t in Base.metadata.sorted_tables if not t.name.startswith('studio_')]
    Base.metadata.create_all(engine,tables=legacy)
    path=Path(__file__).resolve().parents[3]/'alembic/versions/20261230_0022_studio.py'
    spec=importlib.util.spec_from_file_location('studio_migration',path)
    migration=importlib.util.module_from_spec(spec);spec.loader.exec_module(migration)
    with engine.begin() as conn:
        migration.op=Operations(MigrationContext.configure(conn))
        migration.upgrade()
        assert len([x for x in inspect(conn).get_table_names() if x.startswith('studio_')])==11
        migration.downgrade()
        assert not any(x.startswith('studio_') for x in inspect(conn).get_table_names())
        assert 'needs' in inspect(conn).get_table_names()
