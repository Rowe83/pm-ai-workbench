"""E07 needs list, E08 detail, E09 history: scope, filters, projections, hiding."""
import uuid

from sqlalchemy.orm import Session
from tests.studio.queries.conftest import ALICE_LINE, at

from app.models.need import Need
from app.models.studio import StudioNeedState


def bulk_needs(db, count=25):
    ids = []
    for i in range(count):
        need_id = 'n_bulk%02d' % i
        db.add(Need(id=need_id, name='批量需求%02d' % i, biz_line_id=ALICE_LINE,
                    owner_id='alice', updated_at=at(100 + i)))
        db.add(StudioNeedState(need_id=need_id, revision=0, stage='review',
                               stage_source='local', last_activity_at=at(100 + i)))
        ids.append(need_id)
    db.commit()
    return ids


def test_tracked_scope_excludes_drafts_and_archived(alice, bob):
    r = alice.get('/studio/needs')
    assert r.status_code == 200, r.text
    rows = r.json()['items']
    assert [x['needId'] for x in rows] == ['n_demo', 'n_settled', 'n_legacy']
    demo = rows[0]
    assert demo['name'] == '会员定级按净资产'
    assert demo['bizCode'] == 'DEMO_MEMBER' and demo['bizName'] == '会员业务'
    assert demo['ownerName'] == 'alice'
    assert demo['stage'] == 'review' and demo['stageSource'] == 'local'
    assert demo['hasNewDraft'] is True
    assert demo['updatedAt']
    settled = next(x for x in rows if x['needId'] == 'n_settled')
    assert settled['hasNewDraft'] is False
    bob_rows = bob.get('/studio/needs').json()['items']
    assert [x['needId'] for x in bob_rows] == ['n_b']
    assert bob.get('/studio/needs').json()['nextCursor'] is None


def test_drafts_scope_returns_only_own_drafts(alice, bob):
    mine = alice.get('/studio/needs', params={'scope': 'drafts'}).json()['items']
    assert [x['needId'] for x in mine] == ['n_draft']
    theirs = bob.get('/studio/needs', params={'scope': 'drafts'}).json()['items']
    assert [x['needId'] for x in theirs] == ['n_bob_draft']
    assert alice.get('/studio/needs', params={'scope': 'other'}).status_code == 422


def test_stage_filter_and_unknown_projection(alice):
    stage = alice.get('/studio/needs', params={'stage': 'review'}).json()['items']
    assert [x['needId'] for x in stage] == ['n_demo', 'n_settled']
    unknown = alice.get('/studio/needs', params={'stage': 'unknown'}).json()['items']
    assert [x['needId'] for x in unknown] == ['n_legacy']
    assert unknown[0]['stage'] == 'unknown'
    assert unknown[0]['stageSource'] == ''  # 无来源显示未同步
    assert alice.get('/studio/needs', params={'stage': 'draft'}).status_code == 422
    assert alice.get('/studio/needs', params={'stage': 'bogus'}).status_code == 422


def test_query_matches_name_and_authorized_biz_name(alice):
    by_name = alice.get('/studio/needs', params={'q': '净资产'}).json()['items']
    assert [x['needId'] for x in by_name] == ['n_demo']
    by_biz = alice.get('/studio/needs', params={'q': '会员业务'}).json()['items']
    assert [x['needId'] for x in by_biz] == ['n_demo', 'n_settled', 'n_legacy']
    assert alice.get('/studio/needs', params={'q': '不存在'}).json()['items'] == []


def test_unauthorized_biz_code_yields_empty_not_error(alice):
    foreign = alice.get('/studio/needs', params={'bizCode': 'DEMO_LOAN'})
    assert foreign.status_code == 200
    assert foreign.json()['items'] == [] and foreign.json()['nextCursor'] is None
    own = alice.get('/studio/needs', params={'bizCode': 'DEMO_MEMBER'}).json()['items']
    assert [x['needId'] for x in own] == ['n_demo', 'n_settled', 'n_legacy']


def test_needs_pagination_without_gap_or_overlap(alice, db):
    ids = bulk_needs(db)
    seen = []
    cursor = None
    while True:
        params = {'limit': 10}
        if cursor:
            params['cursor'] = cursor
        page = alice.get('/studio/needs', params=params).json()
        seen += [x['needId'] for x in page['items']]
        cursor = page['nextCursor']
        if not cursor:
            break
    assert len(seen) == len(set(seen)) == 28  # 25 bulk + demo, settled, legacy
    assert sorted(seen) == sorted(ids + ['n_demo', 'n_settled', 'n_legacy'])
    # newest activity first: bulk needs outrank the seeded studio activity
    assert seen[0] == 'n_bulk24' and seen[-1] == 'n_legacy'


def test_cursor_is_bound_to_filters(alice):
    first = alice.get('/studio/needs', params={'limit': 2}).json()
    reuse = alice.get('/studio/needs', params={'limit': 2, 'stage': 'review',
                                                'cursor': first['nextCursor']})
    assert reuse.status_code == 400
    assert reuse.json()['detail']['code'] == 'INVALID_CURSOR'


def test_limit_bounds(alice):
    assert alice.get('/studio/needs', params={'limit': 0}).status_code == 422
    assert alice.get('/studio/needs', params={'limit': 101}).status_code == 422
    assert alice.get('/studio/needs', params={'limit': 100}).status_code == 200


def test_need_detail_prefers_review_and_flags_newer_draft(alice):
    r = alice.get('/studio/needs/n_demo')
    assert r.status_code == 200, r.text
    body = r.json()
    assert body['revision'] == 6
    # overview/rules/pending reflect the live snapshot; versions default to the review
    assert body['overview'] == '补充负值净资产的最低等级规则。'
    assert body['rules'] == ['新客户按净资产定级', '负值净资产按最低等级']
    assert body['pending'] == []
    assert body['hasNewDraft'] is True
    assert body['resumeAllowed'] is True
    assert body['nextAction']
    assert body['review']['number'] == 1
    assert body['heads']['prototype']['version'] == 3
    # displayRefs come from the confirmed review, never the newer private draft
    assert [ref['version'] for ref in body['displayRefs'] if ref['kind'] == 'prototype'] == [2]
    assert [ref['version'] for ref in body['displayRefs'] if ref['kind'] == 'document'] == [2]
    # reviewed versions sit on the older snapshot: staleness is visible
    stale = [ref for ref in body['displayRefs'] if ref['kind'] == 'document'][0]
    assert 'SNAPSHOT_BEHIND' in stale['staleReasons']
    # blockers come from the current draft heads
    assert '缺少负净资产规则' in body['blockers']
    assert len(body['history']) == 10  # embedded first page
    assert body['history'][0]['reason'] == '第12条'
    link = body['links'][0]
    assert link['url'] == 'https://lanhu.example/p/1'
    assert link['type'] == 'prototype' and link['source'] == 'legacy'


def test_need_detail_authorization_matrix(alice, bob, carol):
    assert bob.get('/studio/needs/n_demo').status_code == 404
    assert bob.get('/studio/needs/n_draft').status_code == 404
    # drafts are hidden even inside the same business line
    assert carol.get('/studio/needs/n_draft').status_code == 404
    reader = carol.get('/studio/needs/n_demo')
    assert reader.status_code == 200
    assert reader.json()['resumeAllowed'] is False
    assert alice.get('/studio/needs/n_draft').status_code == 200
    assert alice.get('/studio/needs/missing').status_code == 404


def test_need_detail_legacy_projection(alice):
    r = alice.get('/studio/needs/n_legacy')
    assert r.status_code == 200, r.text
    body = r.json()
    assert body['stage'] == 'unknown' and body['stageSource'] == ''
    assert body['revision'] == 0
    assert body['review'] is None and body['heads']['prototype'] is None
    assert body['displayRefs'] == []
    assert body['resumeAllowed'] is True
    assert body['links'][0]['url'] == 'https://lanhu.example/p/legacy'
    assert len(body['history']) == 1
    assert body['history'][0]['action'] == 'imported'


def test_history_pagination_and_foreign_thread_hiding(alice, bob):
    r1 = alice.get('/studio/needs/n_demo/history', params={'limit': 4})
    assert r1.status_code == 200
    page1 = r1.json()
    assert [h['reason'] for h in page1['items']] == ['第12条', '第11条', '第10条', '第9条']
    rows = list(page1['items'])
    cursor = page1['nextCursor']
    while cursor:
        page = alice.get('/studio/needs/n_demo/history',
                         params={'limit': 4, 'cursor': cursor}).json()
        rows += page['items']
        cursor = page['nextCursor']
    assert len(rows) == len(set(h['id'] for h in rows)) == 12
    # entries authored by bob keep their thread linkage hidden from alice
    eleventh = next(h for h in rows if h['reason'] == '第11条')
    assert eleventh['threadId'] is None and eleventh['messageId'] is None
    mine = next(h for h in rows if h['reason'] == '第10条')
    assert mine['threadId'] is not None and mine['messageId'] is not None
    assert bob.get('/studio/needs/n_demo/history').status_code == 404


def test_history_requires_read_and_cursor_binding(alice):
    bad = alice.get('/studio/needs/n_demo/history', params={'cursor': 'junk'})
    assert bad.status_code == 400
    assert bad.json()['detail']['code'] == 'INVALID_CURSOR'
