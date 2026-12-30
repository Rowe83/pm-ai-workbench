"""A09 read services for threads, needs, artifacts and resume.

Authorization runs through app.studio.access before any row is exposed;
unreadable objects surface as NOT_FOUND so cross-line existence never
leaks. Methods only read or flush - the HTTP layer owns commit/rollback,
matching the review and execution modules.
"""
import base64
import json
from datetime import datetime, timezone
from uuid import UUID
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session
from app.models.biz_line import BizLine
from app.models.need import Need
from app.models.studio import (StudioArtifact, StudioHistory, StudioJob,
                               StudioNeedState, StudioProposal, StudioReview,
                               StudioSnapshot, StudioStep, StudioThreadScope)
from app.models.thread import Thread, ThreadMessage
from app.schemas.studio import (ArtifactDetail, ArtifactRef, ExternalLink, Gap,
                                Heads, History, JobView, Message, NeedDetail,
                                NeedRow, Proposal, ReviewRef, StepView,
                                ThreadSummary, ThreadView)
from app.studio.access import can_read_need, can_write_need
from app.studio.execution.service import TERMINAL, receipt
from app.studio.store import StudioStore, StoreConflict, identifier

TRACKED_STAGES = ('review', 'developing', 'testing', 'released', 'unknown')
NEXT_ACTIONS = {
    'draft': '完善草稿后发起评审',
    'review': '跟进研发处理',
    'developing': '跟进测试进展',
    'testing': '跟进上线发布',
    'released': '需求已上线，可跟进效果',
    'unknown': '继续讨论以同步最新进度',
}
DETAIL_HISTORY_PAGE = 10


def utc(value):
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def encode_cursor(binding, keys):
    payload = json.dumps({'f': binding, 'k': [str(k) for k in keys]},
                         sort_keys=True, ensure_ascii=False, separators=(',', ':'))
    return base64.urlsafe_b64encode(payload.encode()).decode().rstrip('=')


def decode_cursor(cursor, binding):
    try:
        padded = cursor + '=' * (-len(cursor) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode())
        if payload.get('f') != binding or not isinstance(payload.get('k'), list):
            raise ValueError('cursor does not match the request filters')
        if len(payload['k']) != 2:
            raise ValueError('cursor keys are incomplete')
        return payload['k']
    except StoreConflict:
        raise
    except Exception:
        raise StoreConflict('INVALID_CURSOR')


def page_limit(limit):
    if limit is None:
        return 20
    if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1 or limit > 100:
        raise StoreConflict('INVALID_INPUT')
    return limit


def _time(value):
    return utc(datetime.fromisoformat(value))


def keyset(expr, id_col, keys, *, first=_time, ident=str, inclusive=False):
    """Strict keyset window on a (sort column, id) pair; ids break ties."""
    value = first(keys[0])
    anchor = ident(keys[1])
    tie = id_col <= anchor if inclusive else id_col < anchor
    return or_(expr < value, and_(expr == value, tie))


def load_need(db: Session, principal, need_id, *, write=False):
    need = db.get(Need, need_id)
    if need is None:
        raise StoreConflict('NOT_FOUND')
    state = db.get(StudioNeedState, need_id)
    stage = state.stage if state else 'unknown'
    allowed = can_write_need(principal, need) if write else can_read_need(principal, need, stage)
    if not allowed:
        raise StoreConflict('NOT_FOUND')
    return need, state


def _uuid(value):
    try:
        return UUID(str(value)) if value else None
    except (ValueError, TypeError):
        return None


def gap_models(raw):
    items = []
    for entry in raw or []:
        if isinstance(entry, dict):
            items.append(Gap(code=str(entry.get('code', '')),
                             message=str(entry.get('message', '')),
                             blocking=bool(entry.get('blocking', False))))
    return items


def ref_model(row, state=None, cls=ArtifactRef, **extra):
    stale = []
    if state is not None:
        if state.current_snapshot_id and row.snapshot_id != state.current_snapshot_id:
            stale.append('SNAPSHOT_BEHIND')
        if (row.kind == 'document' and row.source_proto_id and state.proto_head_id
                and row.source_proto_id != state.proto_head_id):
            stale.append('SOURCE_PROTO_BEHIND')
    return cls(artifact_id=row.id, need_id=row.need_id, kind=row.kind,
               version=row.version, parent_id=row.parent_id,
               source_proto_id=row.source_proto_id, snapshot_id=row.snapshot_id,
               origin=row.origin, created_at=utc(row.created_at),
               created_by=row.created_by, stale_reasons=stale, **extra)


def review_model(row):
    return ReviewRef(review_id=row.id, number=row.number, snapshot_id=row.snapshot_id,
                     proto_id=row.proto_id, doc_id=row.doc_id,
                     confirmed_by=row.confirmed_by, confirmed_at=utc(row.confirmed_at))


def heads_models(db, state):
    heads = Heads()
    if state is None:
        return heads
    for kind, column, target in (('prototype', 'proto_head_id', 'prototype'),
                                  ('document', 'doc_head_id', 'document')):
        head_id = getattr(state, column)
        if head_id is None:
            continue
        row = db.get(StudioArtifact, head_id)
        if row is not None:
            setattr(heads, target, ref_model(row, state))
    return heads


def job_model(db, job, state):
    steps = list(db.scalars(select(StudioStep).where(StudioStep.job_id == job.id)))
    return JobView(**receipt(job),
                   revision=state.revision if state is not None else 0,
                   steps=[StepView(step_id=s.step_key, kind=s.kind, status=s.status,
                                   attempt=s.attempt, artifact_id=s.output_id,
                                   error_code=s.error_code) for s in steps],
                   results=[], retryable=job.status in {'failed', 'partial', 'canceled'},
                   error_code=job.error_code, partial_text=job.partial_text,
                   predecessor_job_id=job.predecessor_id)


def proposal_model(db, row):
    gaps, seen = [], set()
    for artifact_id in (row.proto_id, row.doc_id):
        if artifact_id is None:
            continue
        target = db.get(StudioArtifact, artifact_id)
        if target is None:
            continue
        for gap in gap_models(target.gaps):
            key = (gap.code, gap.message)
            if key not in seen:
                seen.add(key)
                gaps.append(gap)
    return Proposal(proposal_id=row.id, proto_id=row.proto_id, doc_id=row.doc_id,
                    expires_at=utc(row.expires_at), gaps=gaps)


def history_model(row, hidden_threads):
    visible = row.thread_id is not None and row.thread_id not in hidden_threads
    return History(id=row.id, recorded_at=utc(row.recorded_at), actor=row.actor_id,
                   action=row.action, reason=row.reason or '',
                   before_refs=[v for v in (_uuid(x) for x in row.before_refs or []) if v],
                   after_refs=[v for v in (_uuid(x) for x in row.after_refs or []) if v],
                   thread_id=row.thread_id if visible else None,
                   message_id=row.message_id if visible else None)


def thread_summary_model(row, last_message_at=None):
    updated = utc(row.updated_at)
    if last_message_at is not None:
        candidate = utc(last_message_at)
        if candidate > updated:
            updated = candidate
    return ThreadSummary(thread_id=row.id, title=row.title, need_id=row.need_id,
                         updated_at=updated)


def _thread_activity():
    """Order sessions by the later of row update time and newest message.

    Messages do not bump threads.updated_at, so ordering by the column
    alone would bury active sessions under freshly bound stale ones.
    """
    latest = (select(ThreadMessage.thread_id,
                     func.max(ThreadMessage.created_at).label('last_message_at'))
              .group_by(ThreadMessage.thread_id).subquery())
    activity = case((latest.c.last_message_at > Thread.updated_at,
                     latest.c.last_message_at),
                    else_=Thread.updated_at)
    return latest, activity


def need_row_model(need, state, biz_code, biz_name, has_new_draft):
    return NeedRow(need_id=need.id, name=need.name, biz_code=biz_code, biz_name=biz_name,
                   owner_name=need.owner_id, stage=state.stage if state else 'unknown',
                   stage_source=state.stage_source if state else '',
                   updated_at=utc(state.last_activity_at if state else need.updated_at),
                   has_new_draft=has_new_draft)


def page(items, next_cursor):
    return {'items': [item.model_dump(mode='json', by_alias=True) for item in items],
            'nextCursor': next_cursor}


def list_needs(db: Session, principal, *, scope='tracked', stage=None, q=None,
               biz_code=None, cursor=None, limit=None):
    limit = page_limit(limit)
    if scope not in ('tracked', 'drafts'):
        raise StoreConflict('INVALID_INPUT')
    if stage is not None and (stage not in TRACKED_STAGES or scope == 'drafts'):
        # 草稿范围不按阶段过滤：错误组合直接拒绝，避免客户端误以为生效
        raise StoreConflict('INVALID_INPUT')
    binding = {'scope': scope, 'stage': stage, 'q': q, 'biz': biz_code}
    line_ids = [identifier(x) for x in principal.allowed_biz_line_ids]
    activity = func.coalesce(StudioNeedState.last_activity_at, Need.updated_at)
    query = (select(Need, StudioNeedState)
             .outerjoin(StudioNeedState, StudioNeedState.need_id == Need.id)
             .outerjoin(BizLine, BizLine.id == Need.biz_line_id)
             .where(Need.archived.is_(False), Need.biz_line_id.in_(line_ids)))
    if scope == 'drafts':
        query = query.where(StudioNeedState.need_id.is_not(None),
                            StudioNeedState.stage == 'draft',
                            Need.owner_id == principal.actor_id)
    else:
        query = query.where(or_(StudioNeedState.need_id.is_(None),
                                StudioNeedState.stage != 'draft'))
        if stage == 'unknown':
            query = query.where(or_(StudioNeedState.stage == 'unknown',
                                    StudioNeedState.need_id.is_(None)))
        elif stage is not None:
            query = query.where(StudioNeedState.stage == stage)
    if q:
        query = query.where(or_(Need.name.ilike('%' + q + '%'), BizLine.name.ilike('%' + q + '%')))
    if biz_code:
        query = query.where(BizLine.code == biz_code)
    if cursor:
        query = query.where(keyset(activity, Need.id, decode_cursor(cursor, binding)))
    rows = db.execute(query.order_by(activity.desc(), Need.id.desc())
                      .limit(limit + 1)).all()
    has_more = len(rows) > limit
    rows = rows[:limit]
    reviews = {}
    review_ids = [r[1].review_id for r in rows if r[1] is not None and r[1].review_id]
    if review_ids:
        reviews = {r.id: r for r in db.scalars(
            select(StudioReview).where(StudioReview.id.in_(review_ids)))}
    biz_cache = {}
    items = []
    for need, state in rows:
        if need.biz_line_id not in biz_cache:
            line = db.get(BizLine, need.biz_line_id)
            biz_cache[need.biz_line_id] = (line.code, line.name) if line else (None, None)
        code, name = biz_cache[need.biz_line_id]
        review = reviews.get(state.review_id) if state is not None else None
        has_new = False
        if review is not None and state is not None:
            has_new = (state.proto_head_id != review.proto_id
                       or state.doc_head_id != review.doc_id)
        items.append(need_row_model(need, state, code, name, has_new))
    next_cursor = None
    if has_more and rows:
        anchor_need, anchor_state = rows[-1]
        anchor = anchor_state.last_activity_at if anchor_state else anchor_need.updated_at
        next_cursor = encode_cursor(binding, [utc(anchor).isoformat(), anchor_need.id])
    return page(items, next_cursor)


def need_detail(db: Session, principal, need_id):
    need, state = load_need(db, principal, need_id)
    line = db.get(BizLine, need.biz_line_id) if need.biz_line_id else None
    review = None
    if state is not None and state.review_id:
        review = db.get(StudioReview, state.review_id)
    has_new = (review is not None and state is not None
               and (state.proto_head_id != review.proto_id
                    or state.doc_head_id != review.doc_id))
    row = need_row_model(need, state, line.code if line else None,
                         line.name if line else None, has_new)
    heads = heads_models(db, state)
    # 严格从评审或本人可见草稿选取：有评审时优先评审版本，绝不展示更新的私人草稿
    if review is not None:
        display = []
        for artifact_id in (review.proto_id, review.doc_id):
            if artifact_id is None:
                continue
            target = db.get(StudioArtifact, artifact_id)
            if target is not None:
                display.append(ref_model(target, state))
    else:
        display = [heads.prototype, heads.document]
    display = [r for r in display if r is not None]
    snapshot = db.get(StudioSnapshot, state.current_snapshot_id) \
        if state is not None and state.current_snapshot_id else None
    overview = snapshot.summary if snapshot is not None else ''
    rules = [f.get('text', '') for f in (snapshot.facts or [])
             if isinstance(f, dict) and f.get('certainty') == 'confirmed'] \
        if snapshot is not None else []
    blockers = []
    for column in ('prototype', 'document'):
        ref = getattr(heads, column)
        if ref is None:
            continue
        row_artifact = db.get(StudioArtifact, ref.artifact_id)
        for gap in gap_models(row_artifact.gaps if row_artifact else []):
            if gap.blocking and gap.message not in blockers:
                blockers.append(gap.message)
    stage = row.stage
    next_action = '草稿已有更新，确认后发起新评审' if (review is not None and has_new) \
        else NEXT_ACTIONS.get(stage, NEXT_ACTIONS['unknown'])
    links = ([{'type': 'prototype', 'title': 'UI 定稿', 'url': need.ui_link,
               'source': 'legacy', 'syncedAt': None}]
             if need.ui_link else [])
    history_rows = _history_rows(db, need_id, DETAIL_HISTORY_PAGE)
    hidden, _ = _hidden_threads(db, principal, history_rows)
    detail = NeedDetail(**row.model_dump(), revision=state.revision if state else 0,
                        overview=overview, rules=rules,
                        pending=snapshot.pending if snapshot is not None else [],
                        next_action=next_action, blockers=blockers, heads=heads,
                        review=review_model(review) if review is not None else None,
                        display_refs=display,
                        links=[ExternalLink(**link) for link in links],
                        history=[history_model(h, hidden) for h in history_rows],
                        resume_allowed=can_write_need(principal, need) and not need.archived)
    return detail.model_dump(mode='json', by_alias=True)


def _history_rows(db, need_id, limit):
    return list(db.scalars(select(StudioHistory).where(StudioHistory.need_id == need_id)
                           .order_by(StudioHistory.recorded_at.desc(), StudioHistory.id.desc())
                           .limit(limit)))


def _hidden_threads(db, principal, rows):
    thread_ids = {r.thread_id for r in rows if r.thread_id is not None}
    hidden = set()
    if not thread_ids:
        return hidden, thread_ids
    scopes = {s.thread_id: s for s in db.scalars(
        select(StudioThreadScope).where(StudioThreadScope.thread_id.in_(thread_ids)))}
    for thread_id in thread_ids:
        scope = scopes.get(thread_id)
        if scope is not None and scope.owner_id != principal.actor_id:
            hidden.add(thread_id)
    return hidden, thread_ids


def list_history(db: Session, principal, need_id, *, cursor=None, limit=None):
    limit = page_limit(limit)
    load_need(db, principal, need_id)
    binding = {'need': need_id}
    query = select(StudioHistory).where(StudioHistory.need_id == need_id)
    if cursor:
        query = query.where(keyset(StudioHistory.recorded_at, StudioHistory.id,
                                   decode_cursor(cursor, binding), ident=identifier))
    rows = list(db.scalars(query.order_by(StudioHistory.recorded_at.desc(),
                                          StudioHistory.id.desc()).limit(limit + 1)))
    has_more = len(rows) > limit
    rows = rows[:limit]
    hidden, _ = _hidden_threads(db, principal, rows)
    items = [history_model(r, hidden) for r in rows]
    next_cursor = None
    if has_more and rows:
        next_cursor = encode_cursor(binding, [utc(rows[-1].recorded_at).isoformat(), rows[-1].id])
    return page(items, next_cursor)


def list_artifacts(db: Session, principal, need_id, *, kind=None, cursor=None, limit=None):
    limit = page_limit(limit)
    if kind is not None and kind not in ('prototype', 'document'):
        raise StoreConflict('INVALID_INPUT')
    _, state = load_need(db, principal, need_id)
    binding = {'need': need_id, 'kind': kind}
    query = select(StudioArtifact).where(StudioArtifact.need_id == need_id)
    if kind:
        query = query.where(StudioArtifact.kind == kind)
        sort_col = StudioArtifact.version
        first = int
    else:
        sort_col = StudioArtifact.created_at
        first = _time
    if cursor:
        query = query.where(keyset(sort_col, StudioArtifact.id,
                                   decode_cursor(cursor, binding), first=first,
                                   ident=identifier))
    rows = list(db.scalars(query.order_by(sort_col.desc(), StudioArtifact.id.desc())
                           .limit(limit + 1)))
    has_more = len(rows) > limit
    rows = rows[:limit]
    items = [ref_model(r, state) for r in rows]
    next_cursor = None
    if has_more and rows:
        anchor = rows[-1].version if kind else utc(rows[-1].created_at)
        next_cursor = encode_cursor(binding, [anchor, rows[-1].id])
    return page(items, next_cursor)


def artifact_detail(db: Session, principal, artifact_id):
    row = db.get(StudioArtifact, identifier(artifact_id))
    if row is None:
        raise StoreConflict('NOT_FOUND')
    _, state = load_need(db, principal, row.need_id)
    if row.kind == 'document':
        detail = ref_model(row, state, ArtifactDetail, markdown=row.markdown,
                           gaps=gap_models(row.gaps))
    else:
        has_bytes = db.scalar(select(StudioArtifact.id).where(
            StudioArtifact.id == row.id,
            StudioArtifact.html_bytes.is_not(None))) is not None
        detail = ref_model(row, state, ArtifactDetail,
                           entry=(row.manifest or {}).get('entry'),
                           byte_length=row.byte_length, preview_available=has_bytes)
    return detail.model_dump(mode='json', by_alias=True)


def artifact_preview(db: Session, principal, artifact_id):
    row = db.get(StudioArtifact, identifier(artifact_id))
    if row is None or row.kind != 'prototype':
        raise StoreConflict('NOT_FOUND')
    load_need(db, principal, row.need_id)
    if row.html_bytes is None:
        raise StoreConflict('NOT_FOUND')
    return bytes(row.html_bytes)


def thread_view(db: Session, principal, thread_id, *, before=None, message_id=None,
                limit=None):
    limit = page_limit(limit)
    tid = identifier(thread_id)
    thread = db.get(Thread, tid)
    if thread is None:
        raise StoreConflict('NOT_FOUND')
    scope = db.get(StudioThreadScope, tid)
    need = db.get(Need, thread.need_id) if thread.need_id else None
    state = db.get(StudioNeedState, thread.need_id) if need is not None else None
    stage = state.stage if state is not None else 'unknown'
    owned = scope is not None and scope.owner_id == principal.actor_id
    # threads without a scope row are legacy read-only projections: they stay
    # reachable only through the bound need's read authorization
    legacy = scope is None and need is not None and can_read_need(principal, need, stage)
    if not (owned or legacy):
        raise StoreConflict('NOT_FOUND')
    anchor = None
    if message_id is not None:
        anchor = db.get(ThreadMessage, identifier(message_id))
        if anchor is None or anchor.thread_id != tid:
            raise StoreConflict('NOT_FOUND')
    binding = {'thread': str(tid)}
    query = select(ThreadMessage).where(ThreadMessage.thread_id == tid)
    if before:
        query = query.where(keyset(ThreadMessage.created_at, ThreadMessage.id,
                                  decode_cursor(before, binding), ident=identifier))
    if anchor is not None:
        query = query.where(keyset(ThreadMessage.created_at, ThreadMessage.id,
                                  [utc(anchor.created_at).isoformat(), anchor.id],
                                  ident=identifier, inclusive=True))
    rows = list(db.scalars(query.order_by(ThreadMessage.created_at.desc(),
                                         ThreadMessage.id.desc()).limit(limit + 1)))
    has_more = len(rows) > limit
    rows = rows[:limit]
    messages = list(reversed(rows))
    refs, jobs = {}, {}
    message_ids = [m.id for m in messages]
    if message_ids:
        for artifact in db.scalars(select(StudioArtifact).where(
                StudioArtifact.message_id.in_(message_ids))
                .order_by(StudioArtifact.created_at)):
            refs.setdefault(artifact.message_id, []).append(ref_model(artifact, state))
        for job in db.scalars(select(StudioJob).where(or_(
                StudioJob.user_message_id.in_(message_ids),
                StudioJob.assistant_message_id.in_(message_ids)))):
            jobs[job.user_message_id] = job.id
            jobs[job.assistant_message_id] = job.id
    active_jobs = list(db.scalars(select(StudioJob).where(
        StudioJob.thread_id == tid, StudioJob.actor_id == principal.actor_id,
        or_(StudioJob.status.not_in(TERMINAL), StudioJob.status.in_(
            ['failed', 'partial', 'canceled', 'needs_input'])))
        .order_by(StudioJob.created_at.desc()).limit(10)))
    active_jobs.reverse()
    review = None
    proposal = None
    biz_code = None
    if need is not None:
        if state is not None and state.review_id:
            review = db.get(StudioReview, state.review_id)
        proposal = db.scalar(select(StudioProposal).where(
            StudioProposal.need_id == need.id,
            StudioProposal.actor_id == principal.actor_id,
            StudioProposal.consumed_at.is_(None),
            StudioProposal.expires_at > utc(datetime.now(timezone.utc))
        ).order_by(StudioProposal.created_at.desc()))
        if need.biz_line_id:
            line = db.get(BizLine, need.biz_line_id)
            biz_code = line.code if line else None
    elif scope is not None and scope.biz_line_id:
        line = db.get(BizLine, scope.biz_line_id)
        biz_code = line.code if line else None
    next_cursor = None
    if has_more and messages:
        next_cursor = encode_cursor(binding,
                                    [utc(messages[0].created_at).isoformat(), messages[0].id])
    view = ThreadView(thread_id=tid, title=thread.title,
                      need_id=need.id if need else None, biz_code=biz_code,
                      revision=state.revision if state is not None else 0,
                      messages=[Message(id=m.id, role=m.role.value, content=m.content,
                                       created_at=utc(m.created_at),
                                       artifact_refs=refs.get(m.id, []),
                                       job_id=jobs.get(m.id)) for m in messages],
                      next_cursor=next_cursor,
                      active_jobs=[job_model(db, j, state) for j in active_jobs],
                      heads=heads_models(db, state),
                      review=review_model(review) if review is not None else None,
                      proposal=proposal_model(db, proposal) if proposal is not None else None)
    return view.model_dump(mode='json', by_alias=True)


def list_threads(db: Session, principal, *, q=None, cursor=None, limit=None):
    limit = page_limit(limit)
    binding = {'q': q}
    line_ids = [identifier(x) for x in principal.allowed_biz_line_ids]
    latest, activity = _thread_activity()
    query = (select(Thread, latest.c.last_message_at)
             .join(StudioThreadScope, StudioThreadScope.thread_id == Thread.id)
             .where(StudioThreadScope.owner_id == principal.actor_id)
             .outerjoin(latest, latest.c.thread_id == Thread.id)
             .outerjoin(Need, Need.id == Thread.need_id)
             .outerjoin(StudioNeedState, StudioNeedState.need_id == Thread.need_id)
             .where(or_(Thread.need_id.is_(None),
                        and_(Need.biz_line_id.in_(line_ids),
                             or_(StudioNeedState.need_id.is_(None),
                                 StudioNeedState.stage != 'draft',
                                 Need.owner_id == principal.actor_id)))))
    if q:
        query = query.where(Thread.title.ilike('%' + q + '%'))
    if cursor:
        query = query.where(keyset(activity, Thread.id,
                                   decode_cursor(cursor, binding), ident=identifier))
    rows = db.execute(query.order_by(activity.desc(), Thread.id.desc())
                      .limit(limit + 1)).all()
    has_more = len(rows) > limit
    rows = rows[:limit]
    items = [thread_summary_model(thread, last_at) for thread, last_at in rows]
    next_cursor = None
    if has_more and rows:
        anchor_thread, anchor_last = rows[-1]
        updated = utc(anchor_thread.updated_at)
        if anchor_last is not None and utc(anchor_last) > updated:
            updated = utc(anchor_last)
        next_cursor = encode_cursor(binding, [updated.isoformat(), anchor_thread.id])
    return page(items, next_cursor)


def resume_need(db: Session, principal, need_id, preferred_thread_id, key):
    """Return (body, created). Replays the stored receipt for repeated keys."""
    store = StudioStore(db)
    payload = {'preferredThreadId': str(preferred_thread_id) if preferred_thread_id else None}
    operation = 'resume:' + need_id
    replayed = store.get_receipt(principal.actor_id, key, operation, payload)
    need = db.get(Need, need_id)
    if need is None or not can_write_need(principal, need):
        raise StoreConflict('NOT_FOUND')
    if need.archived:
        raise StoreConflict('ACTION_DENIED')
    if replayed is not None:
        return replayed['body'], replayed['created']
    # serialize concurrent resumes on the same need: the second caller
    # re-checks below and reuses the thread the first one created
    db.execute(select(Need).where(Need.id == need_id).with_for_update())
    if preferred_thread_id:
        thread = db.get(Thread, identifier(preferred_thread_id))
        scope = db.get(StudioThreadScope, thread.id) if thread is not None else None
        if (thread is None or thread.need_id != need_id or scope is None
                or scope.owner_id != principal.actor_id):
            raise StoreConflict('NOT_FOUND')
        created = False
    else:
        latest, activity = _thread_activity()
        thread = db.scalar(select(Thread)
                           .join(StudioThreadScope, StudioThreadScope.thread_id == Thread.id)
                           .outerjoin(latest, latest.c.thread_id == Thread.id)
                           .where(Thread.need_id == need_id,
                                  StudioThreadScope.owner_id == principal.actor_id)
                           .order_by(activity.desc(), Thread.id.desc()).limit(1))
        created = thread is None
        if created:
            thread = Thread(title=need.name[:80], need_id=need_id)
            db.add(thread)
            db.flush()
            db.add(StudioThreadScope(thread_id=thread.id, owner_id=principal.actor_id))
            # first authorized continuation lazily projects the legacy record,
            # never swallowing it as a private draft
            store.ensure_state(need_id, stage='unknown')
    state = db.get(StudioNeedState, need_id)
    last_message = db.scalar(select(ThreadMessage)
                             .where(ThreadMessage.thread_id == thread.id)
                             .order_by(ThreadMessage.created_at.desc(),
                                       ThreadMessage.id.desc()).limit(1))
    scope = db.get(StudioThreadScope, thread.id)
    if scope is not None:
        scope.last_seen_at = utc(datetime.now(timezone.utc))
    head = state.proto_head_id if state is not None else None
    body = {'threadId': str(thread.id),
            'messageId': str(last_message.id) if last_message is not None else None,
            'artifactId': str(head) if head is not None else None}
    store.save_receipt(principal.actor_id, key, operation, payload,
                       {'created': created, 'body': body}, str(thread.id))
    db.flush()
    return body, created
