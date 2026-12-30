"""E02 thread view and E16 thread list: pagination, anchors, authorization."""
import uuid

from tests.studio.queries.conftest import (T_BOB, T_DRAFT, T_FREE, T_LEGACY,
                                           T_MAIN, T_OLD)


def test_thread_view_latest_page_context_and_active_jobs(alice):
    r = alice.get('/studio/threads/' + str(T_MAIN))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body['threadId'] == str(T_MAIN)
    assert body['title'] == '会员定级讨论'
    assert body['needId'] == 'n_demo'
    assert body['bizCode'] == 'DEMO_MEMBER'
    assert body['revision'] == 6
    assert len(body['messages']) == 20  # latest page, default limit
    assert [m['content'] for m in body['messages']] == ['m%d' % i for i in range(6, 26)]
    assert body['nextCursor']
    assert body['heads']['prototype']['version'] == 3
    assert body['heads']['document']['version'] == 3
    assert body['review']['number'] == 1
    assert body['review']['protoId']
    assert body['proposal']['protoId'] == body['heads']['prototype']['artifactId']
    jobs = body['activeJobs']
    assert [j['status'] for j in jobs] == ['queued']
    assert jobs[0]['revision'] == 6
    assert jobs[0]['steps'] == []
    last = body['messages'][-1]
    assert last['jobId'] == jobs[0]['jobId']
    assert [ref['kind'] for ref in last['artifactRefs']] == ['document']
    assert last['artifactRefs'][0]['version'] == 3
    assert all(m['role'] == 'user' for m in body['messages'])
    assert all(m['createdAt'] for m in body['messages'])


def test_thread_message_pagination_has_no_gap_or_overlap(alice):
    r1 = alice.get('/studio/threads/%s?limit=10' % T_MAIN)
    assert [m['content'] for m in r1.json()['messages']] == ['m%d' % i for i in range(16, 26)]
    cursor = r1.json()['nextCursor']
    assert cursor
    r2 = alice.get('/studio/threads/%s?limit=10&before=%s' % (T_MAIN, cursor))
    assert [m['content'] for m in r2.json()['messages']] == ['m%d' % i for i in range(6, 16)]
    r3 = alice.get('/studio/threads/%s?limit=10&before=%s'
                   % (T_MAIN, r2.json()['nextCursor']))
    assert [m['content'] for m in r3.json()['messages']] == ['m1', 'm2', 'm3', 'm4', 'm5']
    assert r3.json()['nextCursor'] is None
    seen = [m['id'] for page in (r1, r2, r3) for m in page.json()['messages']]
    assert len(seen) == len(set(seen)) == 25


def test_thread_message_id_anchor_returns_window_ending_at_message(alice):
    # anchor on the oldest message of the latest page: window ends at it
    anchor = alice.get('/studio/threads/%s?limit=10' % T_MAIN).json()['messages'][0]
    assert anchor['content'] == 'm16'
    r = alice.get('/studio/threads/%s?limit=10&messageId=%s' % (T_MAIN, anchor['id']))
    assert r.status_code == 200
    items = r.json()['messages']
    assert [m['content'] for m in items] == ['m%d' % i for i in range(7, 17)]
    assert items[-1]['id'] == anchor['id']
    assert r.json()['nextCursor']  # m1..m6 remain below


def test_thread_authorization_matrix(alice, bob, engine):
    assert bob.get('/studio/threads/' + str(T_MAIN)).status_code == 404
    assert bob.get('/studio/threads/' + str(T_MAIN)).json()['detail']['code'] == 'NOT_FOUND'
    # legacy thread has no scope row: readable through its need's line only
    legacy = alice.get('/studio/threads/' + str(T_LEGACY))
    assert legacy.status_code == 200, legacy.text
    assert legacy.json()['needId'] == 'n_legacy'
    assert bob.get('/studio/threads/' + str(T_LEGACY)).status_code == 404
    # unbound thread stays hidden from other users even without a need
    assert bob.get('/studio/threads/' + str(T_FREE)).status_code == 404
    assert alice.get('/studio/threads/' + str(T_FREE)).status_code == 200
    assert alice.get('/studio/threads/' + str(uuid.uuid4())).status_code == 404


def test_thread_cursor_is_bound_to_thread_and_filters(alice):
    cursor = alice.get('/studio/threads/%s?limit=5' % T_MAIN).json()['nextCursor']
    stale = alice.get('/studio/threads/%s?limit=5&before=%s' % (T_OLD, cursor))
    assert stale.status_code == 400
    assert stale.json()['detail']['code'] == 'INVALID_CURSOR'
    bad = alice.get('/studio/threads/%s?before=not-a-cursor' % T_MAIN)
    assert bad.status_code == 400
    assert bad.json()['detail']['code'] == 'INVALID_CURSOR'


def test_thread_limit_must_be_valid(alice):
    assert alice.get('/studio/threads/%s?limit=0' % T_MAIN).status_code == 422
    assert alice.get('/studio/threads/%s?limit=101' % T_MAIN).status_code == 422
    assert alice.get('/studio/threads/%s?limit=100' % T_MAIN).status_code == 200


def test_thread_requires_identity(engine):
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
    r = TestClient(app).get('/studio/threads/' + str(T_MAIN))
    assert r.status_code == 401
    assert r.json()['detail']['code'] == 'AUTH_REQUIRED'


def test_threads_list_is_mine_recent_first_with_search(alice, bob, carol):
    r = alice.get('/studio/threads')
    assert r.status_code == 200, r.text
    body = r.json()
    # recent first: main(60) > old(40) > draft(30) > free(22)
    ids = [t['threadId'] for t in body['items']]
    assert ids == [str(x) for x in (T_MAIN, T_OLD, T_DRAFT, T_FREE)]
    titles = {t['threadId']: t for t in body['items']}
    assert titles[str(T_OLD)]['needId'] == 'n_demo'
    assert titles[str(T_FREE)]['needId'] is None
    assert all(t['updatedAt'] for t in body['items'])
    # search narrows by title
    q = alice.get('/studio/threads', params={'q': '定级'}).json()['items']
    assert [t['threadId'] for t in q] == [str(T_MAIN), str(T_OLD)]
    # threads belong to their owners: a same-line reader owns none, so the
    # list stays empty and never leaks another user's sessions
    carol_ids = [t['threadId'] for t in carol.get('/studio/threads').json()['items']]
    assert carol_ids == []
    # bob only sees his own line's threads
    bob_ids = [t['threadId'] for t in bob.get('/studio/threads').json()['items']]
    assert str(T_BOB) in bob_ids and str(T_MAIN) not in bob_ids


def test_threads_order_follows_latest_message_activity(alice, db):
    # a stale row timestamp must not bury the thread that owns the newest
    # message: ordering takes the later of the two
    import uuid as uuid_module
    from app.models.studio import StudioThreadScope
    from app.models.thread import Thread, ThreadMessage, ThreadMessageRole
    from tests.studio.queries.conftest import ALICE_LINE, at
    late = Thread(id=uuid_module.uuid4(), title='旧时间戳新消息', need_id='n_demo',
                  updated_at=at(3))
    db.add(late)
    db.add(StudioThreadScope(thread_id=late.id, owner_id='alice', biz_line_id=ALICE_LINE))
    db.add(ThreadMessage(thread_id=late.id, role=ThreadMessageRole.user,
                        content='刚发的消息', created_at=at(70)))
    db.commit()
    body = alice.get('/studio/threads').json()
    assert body['items'][0]['threadId'] == str(late.id)
    assert body['items'][0]['updatedAt'].startswith('2026-12-30T11:10')
    ids = [t['threadId'] for t in body['items']]
    assert ids[1] == str(T_MAIN)


def test_threads_list_pagination_no_gap_or_overlap(alice):
    ids = []
    cursor = None
    while True:
        path = '/studio/threads?limit=2' + (('&cursor=' + cursor) if cursor else '')
        body = alice.get(path).json()
        ids += [t['threadId'] for t in body['items']]
        cursor = body['nextCursor']
        if not cursor:
            break
    assert len(ids) == len(set(ids)) == 4
    # a threads cursor bound to no query cannot be reused with a search filter
    probe = alice.get('/studio/threads?limit=2')
    mixed = alice.get('/studio/threads?q=定级&cursor=' + probe.json()['nextCursor'])
    assert mixed.status_code == 400
    assert mixed.json()['detail']['code'] == 'INVALID_CURSOR'
