import pytest
from sqlalchemy import create_engine,select
from sqlalchemy.orm import Session
from app.db import Base
from app.models.need import Need
from app.models.thread import Thread
from app.models.studio import StudioSnapshot,StudioReview
from app.studio.store import StudioStore,StoreConflict


@pytest.fixture
def ctx():
    engine=create_engine('sqlite://');Base.metadata.create_all(engine)
    with Session(engine) as db:
        n=Need(id='n',name='测试',owner_id='u');db.add(n)
        t=Thread(title='讨论',need_id='n');db.add(t);db.flush()
        st=StudioStore(db);st.ensure_state('n')
        snap=StudioSnapshot(need_id='n',facts=[{'text':'规则'}]);db.add(snap);db.flush()
        a=st.save_artifact(need_id='n',kind='document',snapshot_id=snap.id,expected_revision=0,created_by='u',markdown='# 背景\n测试')
        yield db,t,st,a


def test_propose_does_not_advance_stage_confirm_is_frozen(ctx):
    from app.studio.review import ReviewService
    db,t,store,a=ctx;s=ReviewService(db)
    p=s.propose('n',t.id,'u',1,doc_id=a.id)
    assert store.ensure_state('n').stage=='draft'
    r=s.confirm('n',p.id,'u',1)
    assert r.doc_id==a.id
    assert store.ensure_state('n').stage=='review'
    with pytest.raises(StoreConflict,match='PROPOSAL_STALE'):s.confirm('n',p.id,'u',2)
    assert len(list(db.scalars(select(StudioReview))))==1


def test_changed_revision_cannot_confirm(ctx):
    from app.studio.review import ReviewService
    db,t,store,a=ctx;s=ReviewService(db)
    p=s.propose('n',t.id,'u',1,doc_id=a.id)
    store.advance_revision('n',1)
    with pytest.raises(StoreConflict,match='PROPOSAL_STALE'):s.confirm('n',p.id,'u',2)


def test_other_actor_and_withdrawal_block_confirm(ctx):
    from app.studio.review import ReviewService
    db,t,store,a=ctx;s=ReviewService(db)
    p=s.propose('n',t.id,'u',1,doc_id=a.id)
    with pytest.raises(StoreConflict,match='NOT_FOUND'):s.confirm('n',p.id,'other',1)
    s.withdraw('n',p.id,'u')
    with pytest.raises(StoreConflict,match='PROPOSAL_STALE'):s.confirm('n',p.id,'u',1)


def test_manual_save_preserves_parent_and_baseline(ctx):
    from app.studio.review import ReviewService
    db,t,store,a=ctx;s=ReviewService(db)
    p=s.propose('n',t.id,'u',1,doc_id=a.id);r=s.confirm('n',p.id,'u',1)
    updated=s.save_document('n',t.id,'u',a.id,2,'# 背景\n新稿')
    assert updated.parent_id==a.id and updated.version==2
    assert r.doc_id==a.id
    with pytest.raises(StoreConflict,match='BASE_MISMATCH'):
        s.save_document('n',t.id,'u',a.id,3,'# 背景\n冲突稿')


def test_http_review_requires_identity():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from app.api.v1.studio_review import router
    import uuid
    app=FastAPI();app.include_router(router)
    r=TestClient(app).post('/studio/needs/n/reviews',json={'threadId':str(uuid.uuid4()),'proposalId':str(uuid.uuid4()),'expectedRevision':1},headers={'Idempotency-Key':str(uuid.uuid4())})
    assert r.status_code==401
