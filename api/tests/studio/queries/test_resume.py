"""E10 resume: recent-thread reuse, preferred thread, locked idempotent creation."""
import uuid

from sqlalchemy import select
from tests.studio.queries.conftest import T_BOB, T_DRAFT, T_LEGACY, T_MAIN, T_OLD


def test_resume_returns_most_recent_accessible_thread(alice):
    r = alice.post('/studio/needs/n_demo/resume', json={},
                   headers={'Idempotency-Key': str(uuid.uuid4())})
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body) == {'threadId', 'messageId', 'artifactId'}
    assert body['threadId'] == str(T_MAIN)  # updated most recently
    assert body['artifactId']  # positioned on the current prototype head
    listing = alice.get('/studio/threads/' + body['threadId']).json()
    assert body['messageId'] == listing['messages'][-1]['id']


def test_resume_preferred_thread_and_mismatched_rejections(alice, bob, carol):
    key = str(uuid.uuid4())
    r = alice.post('/studio/needs/n_demo/resume',
                   json={'preferredThreadId': str(T_OLD)},
                   headers={'Idempotency-Key': key})
    assert r.status_code == 200 and r.json()['threadId'] == str(T_OLD)
    # bob's thread is neither alice's nor bound to this need
    assert alice.post('/studio/needs/n_demo/resume',
                      json={'preferredThreadId': str(T_BOB)},
                      headers={'Idempotency-Key': str(uuid.uuid4())}).status_code == 404
    # alice's own thread bound to a different need
    assert alice.post('/studio/needs/n_demo/resume',
                      json={'preferredThreadId': str(T_DRAFT)},
                      headers={'Idempotency-Key': str(uuid.uuid4())}).status_code == 404
    # bob cannot resume alice's need; carol is a reader, not a writer
    assert bob.post('/studio/needs/n_demo/resume', json={},
                    headers={'Idempotency-Key': str(uuid.uuid4())}).status_code == 404
    assert carol.post('/studio/needs/n_demo/resume', json={},
                      headers={'Idempotency-Key': str(uuid.uuid4())}).status_code == 404
    assert alice.post('/studio/needs/missing/resume', json={},
                      headers={'Idempotency-Key': str(uuid.uuid4())}).status_code == 404


def test_resume_creates_once_under_lock_and_is_idempotent(alice, db):
    from app.models.studio import StudioNeedState, StudioThreadScope
    from app.models.thread import Thread, ThreadStatus
    key = str(uuid.uuid4())
    first = alice.post('/studio/needs/n_legacy/resume', json={},
                      headers={'Idempotency-Key': key})
    assert first.status_code == 201, first.text
    created = first.json()['threadId']
    assert first.json()['messageId'] is None and first.json()['artifactId'] is None
    row = db.get(Thread, uuid.UUID(created))
    assert row.need_id == 'n_legacy' and row.status == ThreadStatus.open
    assert db.get(StudioThreadScope, row.id).owner_id == 'alice'
    # lazy state projection after the first authorized continuation
    state = db.get(StudioNeedState, 'n_legacy')
    assert state is not None and state.stage == 'unknown'

    second = alice.post('/studio/needs/n_legacy/resume', json={},
                       headers={'Idempotency-Key': str(uuid.uuid4())})
    assert second.status_code == 200 and second.json()['threadId'] == created
    threads = db.scalars(select(Thread).where(Thread.need_id == 'n_legacy')).all()
    assert len([t for t in threads if t.id != T_LEGACY]) == 1  # no duplicates

    replay = alice.post('/studio/needs/n_legacy/resume', json={},
                        headers={'Idempotency-Key': key})
    assert replay.status_code == 201  # replays the original outcome
    assert replay.json()['threadId'] == created

    # same key with a different payload is a reuse conflict
    conflict = alice.post('/studio/needs/n_legacy/resume',
                         json={'preferredThreadId': created},
                         headers={'Idempotency-Key': key})
    assert conflict.status_code == 409
    assert conflict.json()['detail']['code'] == 'KEY_REUSED'


def test_resume_archived_denied_and_identity_required(alice, engine):
    denied = alice.post('/studio/needs/n_archived/resume', json={},
                        headers={'Idempotency-Key': str(uuid.uuid4())})
    assert denied.status_code == 403
    assert denied.json()['detail']['code'] == 'ACTION_DENIED'
    no_key = alice.post('/studio/needs/n_demo/resume', json={})
    assert no_key.status_code == 422
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import Session
    from app.db import get_db
    from app.api.v1.studio_queries import router
    app = FastAPI()
    app.include_router(router)

    def db_override():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = db_override
    anonymous = TestClient(app).post('/studio/needs/n_demo/resume', json={},
                                     headers={'Idempotency-Key': str(uuid.uuid4())})
    assert anonymous.status_code == 401
    assert anonymous.json()['detail']['code'] == 'AUTH_REQUIRED'
