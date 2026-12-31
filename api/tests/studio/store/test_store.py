import uuid
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from app.db import Base
import app.models

def test_models_registered():
    assert 'studio_artifacts' in Base.metadata.tables

def test_revision_and_receipt():
    from app.studio.store import StudioStore, StoreConflict
    from app.models.need import Need
    engine=create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(Need(id='n_test',name='测试'));db.flush()
        store=StudioStore(db)
        state=store.ensure_state('n_test')
        assert state.revision==0
        assert store.advance_revision('n_test',0)==1
        with pytest.raises(StoreConflict): store.advance_revision('n_test',0)
        store.save_receipt('u','key','command',{'text':'a'},{'ok':True})
        assert store.get_receipt('u','key','command',{'text':'a'})=={'ok':True}
        with pytest.raises(StoreConflict): store.get_receipt('u','key','command',{'text':'b'})
        db.rollback()
        assert db.get(Need,'n_test') is None
