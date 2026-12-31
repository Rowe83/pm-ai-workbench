"""Shared fixtures for A09 read-service tests. Seeds a two-line authorization matrix.

alice/carol share line DEMO_MEMBER; bob owns DEMO_LOAN. Need rows cover a
reviewed need with newer drafts, a settled need, a private draft per line, an
archived need, and a legacy need without studio_need_state.
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  register every ORM model before create_all
from app.db import Base, get_db
from app.models.biz_line import BizLine
from app.models.need import Need
from app.models.studio import (StudioArtifact, StudioHistory, StudioJob,
                               StudioNeedState, StudioProposal, StudioReview,
                               StudioSnapshot, StudioThreadScope)
from app.models.thread import (Thread, ThreadMessage, ThreadMessageRole,
                               ThreadStatus)
from app.studio.access import Principal

ALICE_LINE = uuid.UUID('9ec2fe84-3149-4b15-b8a2-5f5e0ce4608a')
BOB_LINE = uuid.UUID('7419c9d6-e230-4074-ae5a-1456fadfcba6')
T_MAIN = uuid.UUID('11111111-1111-4111-8111-111111111111')
T_OLD = uuid.UUID('22222222-2222-4222-8222-222222222222')
T_DRAFT = uuid.UUID('33333333-3333-4333-8333-333333333333')
T_BOB = uuid.UUID('44444444-4444-4444-8444-444444444444')
T_BOB_DRAFT = uuid.UUID('55555555-5555-4555-8555-555555555555')
T_LEGACY = uuid.UUID('66666666-6666-4666-8666-666666666666')
T_FREE = uuid.UUID('77777777-7777-4777-8777-777777777777')

T0 = datetime(2026, 12, 30, 10, 0, 0, tzinfo=timezone.utc)


def at(minutes):
    return T0 + timedelta(minutes=minutes)


def message(db, thread_id, content, minute, role=ThreadMessageRole.user):
    row = ThreadMessage(thread_id=thread_id, role=role, content=content,
                        created_at=at(minute))
    db.add(row)
    db.flush()
    return row


def artifact(db, need_id, kind, version, snapshot_id, minute, *, html=None,
             markdown=None, source_proto_id=None, parent_id=None, origin='od',
             gaps=None, message_id=None, manifest=None, legacy_key=None):
    body = html.encode() if html else (markdown or '').encode()
    row = StudioArtifact(need_id=need_id, kind=kind, version=version,
                         snapshot_id=snapshot_id, origin=origin,
                         created_by='alice', html_bytes=html.encode() if html else None,
                         markdown=markdown, byte_length=len(body),
                         content_digest=uuid.uuid4().hex, source_proto_id=source_proto_id,
                         parent_id=parent_id, gaps=gaps or [], message_id=message_id,
                         manifest=manifest or {}, legacy_key=legacy_key,
                         created_at=at(minute))
    db.add(row)
    db.flush()
    return row


def seed(db):
    db.add_all([BizLine(id=ALICE_LINE, code='DEMO_MEMBER', name='会员业务'),
                BizLine(id=BOB_LINE, code='DEMO_LOAN', name='贷款业务')])
    db.add_all([
        Need(id='n_demo', name='会员定级按净资产', biz_line_id=ALICE_LINE,
             owner_id='alice', ui_link='https://lanhu.example/p/1', updated_at=at(50)),
        Need(id='n_settled', name='权益到期提醒', biz_line_id=ALICE_LINE,
             owner_id='alice', updated_at=at(45)),
        Need(id='n_draft', name='草稿中的积分方案', biz_line_id=ALICE_LINE,
             owner_id='alice', updated_at=at(20)),
        Need(id='n_archived', name='已归档旧需求', biz_line_id=ALICE_LINE,
             owner_id='alice', archived=True, updated_at=at(10)),
        Need(id='n_legacy', name='存量客户分层', biz_line_id=ALICE_LINE,
             owner_id='alice', ui_link='https://lanhu.example/p/legacy', updated_at=at(40)),
        Need(id='n_b', name='贷款额度测算', biz_line_id=BOB_LINE,
             owner_id='bob', updated_at=at(35)),
        Need(id='n_bob_draft', name='还款计划草稿', biz_line_id=BOB_LINE,
             owner_id='bob', updated_at=at(15)),
    ])
    db.flush()

    # n_demo: confirmed review R1 on P2/D2, then newer drafts P3/D3 on snapshot2.
    snap1 = StudioSnapshot(need_id='n_demo', facts=[
        {'text': '新客户按净资产定级', 'certainty': 'confirmed', 'source_message_id': str(uuid.uuid4())},
        {'text': '存量客户维持总资产规则', 'certainty': 'confirmed', 'source_message_id': str(uuid.uuid4())},
        {'text': '阈值待财务确认', 'certainty': 'pending', 'source_message_id': str(uuid.uuid4())}],
        pending=['阈值与财务对齐'],
        summary='把新增客户的定级依据从总资产切换为净资产。')
    snap2 = StudioSnapshot(need_id='n_demo', facts=[
        {'text': '新客户按净资产定级', 'certainty': 'confirmed', 'source_message_id': str(uuid.uuid4())},
        {'text': '负值净资产按最低等级', 'certainty': 'confirmed', 'source_message_id': str(uuid.uuid4())}],
        pending=[], summary='补充负值净资产的最低等级规则。')
    db.add_all([snap1, snap2])
    db.flush()
    p1 = artifact(db, 'n_demo', 'prototype', 1, snap1.id, 1, html='<html>P1</html>')
    p2 = artifact(db, 'n_demo', 'prototype', 2, snap1.id, 2, html='<html>P2</html>', parent_id=p1.id)
    d1 = artifact(db, 'n_demo', 'document', 1, snap1.id, 3, markdown='# 背景\nD1', source_proto_id=p2.id)
    d2 = artifact(db, 'n_demo', 'document', 2, snap1.id, 4, markdown='# 背景\nD2', source_proto_id=p2.id,
                  parent_id=d1.id, gaps=[{'code': 'DOC_GAP', 'message': '历史待确认项', 'blocking': False}])
    p3 = artifact(db, 'n_demo', 'prototype', 3, snap2.id, 5, html='<html>P3</html>',
                  parent_id=p2.id, manifest={'entry': 'index.html'})
    d3 = artifact(db, 'n_demo', 'document', 3, snap2.id, 6, markdown='# 背景\nD3', source_proto_id=p3.id,
                  parent_id=d2.id, gaps=[
                      {'code': 'DOC_GAP', 'message': '例外规则待确认', 'blocking': False},
                      {'code': 'RULE_MISSING', 'message': '缺少负净资产规则', 'blocking': True}])

    st = StudioNeedState(need_id='n_demo', revision=6, stage='review',
                         stage_source='local', current_snapshot_id=snap2.id,
                         proto_head_id=p3.id, doc_head_id=d3.id,
                         last_activity_at=at(50))
    db.add(st)
    db.flush()
    prop = StudioProposal(need_id='n_demo', actor_id='alice', thread_id=T_MAIN,
                          snapshot_id=snap1.id, proto_id=p2.id, doc_id=d2.id,
                          base_revision=4, expires_at=at(30), consumed_at=at(31))
    db.add(prop)
    db.flush()
    rev = StudioReview(need_id='n_demo', number=1, proposal_id=prop.id,
                       snapshot_id=snap1.id, proto_id=p2.id, doc_id=d2.id,
                       confirmed_by='alice', confirmed_at=at(31))
    db.add(rev)
    db.flush()
    st.review_id = rev.id
    # 未消费提议必须"未过期"：夹具其余时间锚定 T0，但该提议被 thread view
    # 按 expires_at > now 过滤，用动态未来时间避免随日期推移变成过期数据。
    db.add(StudioProposal(need_id='n_demo', actor_id='alice', thread_id=T_MAIN,
                          snapshot_id=snap2.id, proto_id=p3.id, doc_id=d3.id,
                          base_revision=6,
                          expires_at=datetime.now(timezone.utc) + timedelta(days=7)))

    # n_settled: heads equal the confirmed review, so hasNewDraft is false.
    snap3 = StudioSnapshot(need_id='n_settled', facts=[], pending=[],
                           summary='到期前七天推送提醒。')
    db.add(snap3)
    db.flush()
    s1 = artifact(db, 'n_settled', 'prototype', 1, snap3.id, 10, html='<html>S1</html>')
    s2 = artifact(db, 'n_settled', 'document', 1, snap3.id, 11, markdown='# 背景\nS2')
    st2 = StudioNeedState(need_id='n_settled', revision=2, stage='review',
                          stage_source='local', current_snapshot_id=snap3.id,
                          proto_head_id=s1.id, doc_head_id=s2.id,
                          last_activity_at=at(45))
    db.add(st2)
    db.flush()
    prop2 = StudioProposal(need_id='n_settled', actor_id='alice', thread_id=T_OLD,
                           snapshot_id=snap3.id, proto_id=s1.id, doc_id=s2.id,
                           base_revision=1, expires_at=at(40), consumed_at=at(41))
    db.add(prop2)
    db.flush()
    rev2 = StudioReview(need_id='n_settled', number=1, proposal_id=prop2.id,
                        snapshot_id=snap3.id, proto_id=s1.id, doc_id=s2.id,
                        confirmed_by='alice', confirmed_at=at(41))
    db.add(rev2)
    db.flush()
    st2.review_id = rev2.id

    # private drafts, archived, bob's line
    db.add(StudioNeedState(need_id='n_draft', revision=0, stage='draft',
                           stage_source='local', last_activity_at=at(20)))
    db.add(StudioNeedState(need_id='n_archived', revision=1, stage='review',
                           stage_source='local', last_activity_at=at(10)))
    db.add(StudioNeedState(need_id='n_b', revision=3, stage='developing',
                           stage_source='local', last_activity_at=at(35)))
    db.add(StudioNeedState(need_id='n_bob_draft', revision=0, stage='draft',
                           stage_source='local', last_activity_at=at(15)))

    # threads: alice's main thread with 25 messages and jobs; older bound
    # thread; draft thread; bob's threads; a legacy thread without scope.
    db.add_all([
        Thread(id=T_MAIN, title='会员定级讨论', need_id='n_demo', updated_at=at(60)),
        Thread(id=T_OLD, title='定级旧讨论', need_id='n_demo', updated_at=at(40)),
        Thread(id=T_DRAFT, title='积分草稿讨论', need_id='n_draft', updated_at=at(30)),
        Thread(id=T_BOB, title='额度测算讨论', need_id='n_b', updated_at=at(55)),
        Thread(id=T_BOB_DRAFT, title='还款计划讨论', need_id='n_bob_draft', updated_at=at(25)),
        Thread(id=T_LEGACY, title='存量分层历史', need_id='n_legacy',
               status=ThreadStatus.done, updated_at=at(5)),
        Thread(id=T_FREE, title='无需求闲聊', updated_at=at(22)),
    ])
    db.add_all([
        StudioThreadScope(thread_id=T_MAIN, owner_id='alice', biz_line_id=ALICE_LINE, last_seen_at=at(60)),
        StudioThreadScope(thread_id=T_OLD, owner_id='alice', biz_line_id=ALICE_LINE, last_seen_at=at(40)),
        StudioThreadScope(thread_id=T_DRAFT, owner_id='alice', biz_line_id=ALICE_LINE, last_seen_at=at(30)),
        StudioThreadScope(thread_id=T_BOB, owner_id='bob', biz_line_id=BOB_LINE, last_seen_at=at(55)),
        StudioThreadScope(thread_id=T_BOB_DRAFT, owner_id='bob', biz_line_id=BOB_LINE, last_seen_at=at(25)),
        StudioThreadScope(thread_id=T_FREE, owner_id='alice', last_seen_at=at(22)),
    ])
    db.flush()
    messages = [message(db, T_MAIN, 'm%d' % i, i) for i in range(1, 26)]
    d3.message_id = messages[24].id
    legacy_first = message(db, T_LEGACY, '旧的结论', 1, role=ThreadMessageRole.assistant)
    message(db, T_LEGACY, '旧的问题', 2)
    active = StudioJob(thread_id=T_MAIN, need_id='n_demo', actor_id='alice',
                       user_message_id=messages[23].id, assistant_message_id=messages[24].id,
                       status='queued', latest_seq=1, input={}, plan={})
    db.add(active)
    db.add(StudioJob(thread_id=T_MAIN, need_id='n_demo', actor_id='alice',
                     user_message_id=messages[21].id, assistant_message_id=messages[22].id,
                     status='succeeded', latest_seq=3, input={}, plan={}))
    db.add(StudioJob(thread_id=T_MAIN, need_id='n_demo', actor_id='bob',
                     user_message_id=messages[19].id, assistant_message_id=messages[20].id,
                     status='queued', latest_seq=1, input={}, plan={}))
    db.flush()

    # legacy artifact readable through the compat projection
    snap4 = StudioSnapshot(need_id='n_legacy', facts=[], pending=[], summary='存量客户分层结论。')
    db.add(snap4)
    db.flush()
    legacy_artifact = artifact(db, 'n_legacy', 'prototype', 1, snap4.id, 3,
                               html='<html>legacy</html>', origin='legacy',
                               manifest={'entry': 'index.html'},
                               legacy_key='proto:n_legacy:final')
    legacy_artifact.message_id = legacy_first.id
    db.flush()

    # history: alice entries carry her thread, one bob-authored entry keeps a
    # foreign thread id that must be hidden from alice's history reads.
    for i in range(1, 13):
        db.add(StudioHistory(
            need_id='n_demo', actor_id='alice' if i <= 10 else 'bob',
            action='review.confirmed' if i == 1 else 'artifact.saved',
            reason='第%d条' % i,
            thread_id=T_MAIN if i <= 10 else T_BOB,
            message_id=messages[min(i, 24)].id if i != 11 else None,
            before_refs=[], after_refs=[str(uuid.uuid4()) for _ in range(1)],
            recorded_at=at(10 + i)))
    db.add(StudioHistory(need_id='n_legacy', actor_id='alice', action='imported',
                         reason='旧资料导入', thread_id=T_LEGACY, recorded_at=at(8)))
    db.commit()


@pytest.fixture
def engine():
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False},
                           poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with sessionmaker(bind=engine)() as db:
        seed(db)
    yield engine
    engine.dispose()


@pytest.fixture
def db(engine):
    with Session(engine) as session:
        yield session


def build_client(engine, actor, lines):
    from app.api.v1.studio_jobs import get_principal
    from app.api.v1.studio_queries import router
    app = FastAPI()
    app.include_router(router)

    def db_override():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = db_override
    app.dependency_overrides[get_principal] = lambda: Principal(
        actor, frozenset(str(x) for x in lines))
    return TestClient(app)


@pytest.fixture
def alice(engine):
    return build_client(engine, 'alice', [ALICE_LINE])


@pytest.fixture
def bob(engine):
    return build_client(engine, 'bob', [BOB_LINE])


@pytest.fixture
def carol(engine):
    # same line as alice, never an owner: reader-only authorization
    return build_client(engine, 'carol', [ALICE_LINE])
