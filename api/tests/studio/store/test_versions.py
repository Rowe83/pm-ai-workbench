import uuid
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from app.db import Base
import app.models
from app.models.need import Need
from app.models.studio import StudioSnapshot, StudioArtifact
from app.studio.store import StudioStore, StoreConflict


def test_immutable_versions_and_foreign_sources():
    engine=create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Need(id='n_a',name='A'), Need(id='n_b',name='B')]); db.flush()
        store=StudioStore(db); store.ensure_state('n_a'); store.ensure_state('n_b')
        snap=StudioSnapshot(need_id='n_a'); foreign=StudioSnapshot(need_id='n_b')
        db.add_all([snap,foreign]);db.flush()
        with pytest.raises(StoreConflict):
            store.save_artifact(need_id='n_a',kind='document',expected_revision=0,
                snapshot_id=foreign.id,created_by='u',markdown='x')
        p=store.save_artifact(need_id='n_a',kind='prototype',expected_revision=0,
                snapshot_id=snap.id,created_by='u',html_bytes=b'<html>v1</html>')
        d=store.save_artifact(need_id='n_a',kind='document',expected_revision=1,
                snapshot_id=snap.id,created_by='u',markdown='spec',source_proto_id=p.id)
        d2=store.save_artifact(need_id='n_a',kind='document',expected_revision=2,
                snapshot_id=snap.id,created_by='u',markdown='revised',parent_id=d.id,source_proto_id=p.id)
        assert d2.version==2 and d.markdown=='spec' and d2.source_proto_id==p.id
        with pytest.raises(StoreConflict):
            store.save_artifact(need_id='n_a',kind='document',expected_revision=2,
                snapshot_id=snap.id,created_by='u',markdown='conflict')
        assert len(store.artifacts('n_a'))==3

def test_lease_token_expiry_and_event_sequence():
    from datetime import datetime, timezone, timedelta
    from app.models.thread import Thread, ThreadMessage, ThreadMessageRole
    from app.models.studio import StudioJob
    engine=create_engine('sqlite://');Base.metadata.create_all(engine)
    with Session(engine) as db:
        thread=Thread(title='lease');db.add(thread);db.flush()
        user=ThreadMessage(thread_id=thread.id,role=ThreadMessageRole.user,content='u')
        assistant=ThreadMessage(thread_id=thread.id,role=ThreadMessageRole.assistant,content='')
        db.add_all([user,assistant]);db.flush()
        job=StudioJob(thread_id=thread.id,actor_id='u',user_message_id=user.id,assistant_message_id=assistant.id)
        db.add(job);db.flush();store=StudioStore(db)
        claimed=store.claim_job();assert claimed.id==job.id
        with pytest.raises(StoreConflict):store.require_lease(job,'invalid')
        assert store.append_event(job.id,'job.started',{},lease_token=job.lease_token).seq==1
        assert store.append_event(job.id,'step.progress',{}).seq==2
        assert [e.seq for e in store.events(job.id,after=1)]==[2]
        job.lease_until=datetime.now(timezone.utc)-timedelta(seconds=1)
        with pytest.raises(StoreConflict):store.renew_lease(job.id,job.lease_token)
