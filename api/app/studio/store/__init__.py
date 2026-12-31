"""Transaction-scoped persistence helpers. Callers own commit and rollback."""
from datetime import datetime, timezone, timedelta
import hashlib
import json
import uuid
from sqlalchemy import select, update, func, or_
from sqlalchemy.orm import Session, aliased
from app.models.studio import (StudioNeedState, StudioReceipt, StudioJob, StudioEvent,
                              StudioArtifact, StudioThreadScope, StudioSnapshot)


class StoreConflict(ValueError):
    def __init__(self, code, current_revision=None):
        super().__init__(code)
        self.code = code
        self.current_revision = current_revision


def identifier(value):
    return value if isinstance(value, uuid.UUID) else uuid.UUID(str(value))


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                     separators=(',', ':'), default=str).encode()).hexdigest()


class StudioStore:
    def __init__(self, session: Session):
        self.session = session

    def ensure_state(self, need_id, *, stage='draft'):
        row = self.session.get(StudioNeedState, need_id)
        if row is None:
            row = StudioNeedState(need_id=need_id, stage=stage)
            self.session.add(row)
            self.session.flush()
        return row

    def advance_revision(self, need_id, expected_revision):
        result = self.session.execute(update(StudioNeedState).where(
            StudioNeedState.need_id == need_id,
            StudioNeedState.revision == expected_revision,
        ).values(revision=expected_revision + 1, last_activity_at=datetime.now(timezone.utc)))
        if result.rowcount != 1:
            row = self.session.get(StudioNeedState, need_id, populate_existing=True)
            raise StoreConflict('REVISION_CONFLICT', row.revision if row else None)
        self.session.flush()
        return expected_revision + 1

    def get_receipt(self, actor_id, key, operation, request):
        row = self.session.scalar(select(StudioReceipt).where(
            StudioReceipt.actor_id == actor_id, StudioReceipt.key == key))
        if row is None:
            return None
        if row.operation != operation or row.request_fingerprint != fingerprint(request):
            raise StoreConflict('KEY_REUSED')
        return row.response

    def save_receipt(self, actor_id, key, operation, request, response, resource_id=None):
        old = self.get_receipt(actor_id, key, operation, request)
        if old is not None:
            return old
        self.session.add(StudioReceipt(actor_id=actor_id, key=key, operation=operation,
            request_fingerprint=fingerprint(request), response=response, resource_id=resource_id))
        self.session.flush()
        return response

    def append_event(self, job_id, event_type, payload, *, lease_token=None):
        job = self.session.scalar(select(StudioJob).where(
            StudioJob.id == identifier(job_id)).with_for_update())
        if job is None:
            raise StoreConflict('NOT_FOUND')
        if lease_token is not None:
            self.require_lease(job, lease_token)
        job.latest_seq += 1
        event = StudioEvent(job_id=job.id, seq=job.latest_seq, attempt=job.attempt,
                            type=event_type, payload=payload)
        self.session.add(event)
        self.session.flush()
        return event

    def events(self, job_id, after=0, limit=100):
        return list(self.session.scalars(select(StudioEvent).where(
            StudioEvent.job_id == identifier(job_id), StudioEvent.seq > after)
            .order_by(StudioEvent.seq).limit(min(limit, 100))))

    def claim_job(self, lease_seconds=45):
        now = datetime.now(timezone.utc)
        busy = aliased(StudioJob)
        blocked = select(busy.id).where(
            busy.status.in_(['running', 'canceling', 'reconciling']),
            or_(busy.thread_id == StudioJob.thread_id,
                (busy.need_id.is_not(None)) & (busy.need_id == StudioJob.need_id))).exists()
        row = self.session.scalar(select(StudioJob).where(
            StudioJob.status == 'queued', StudioJob.predecessor_id.is_(None), ~blocked
        ).order_by(StudioJob.created_at).with_for_update(skip_locked=True).limit(1))
        if row is None:
            return None
        row.status = 'running'
        row.lease_token = str(uuid.uuid4())
        row.lease_until = now + timedelta(seconds=lease_seconds)
        self.session.flush()
        return row

    @staticmethod
    def require_lease(job, lease_token):
        expires = job.lease_until
        if expires and expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if job.lease_token != lease_token or not expires or expires <= datetime.now(timezone.utc):
            raise StoreConflict('LEASE_EXPIRED')

    def recover_expired(self):
        rows = list(self.session.scalars(select(StudioJob).where(
            StudioJob.status.in_(['running', 'canceling']),
            StudioJob.lease_until < datetime.now(timezone.utc)).with_for_update(skip_locked=True)))
        for job in rows:
            job.status = 'reconciling'
            job.error_code = 'UPSTREAM_UNKNOWN'
            job.lease_token = None
            self.append_event(job.id, 'step.progress', {'kind': 'reconcile',
                'phase': 'reconciling', 'label': '任务中断，正在核对执行结果'})
        self.session.flush()
        return rows

    def renew_lease(self, job_id, lease_token, lease_seconds=45):
        row = self.session.scalar(select(StudioJob).where(
            StudioJob.id == identifier(job_id)).with_for_update())
        if row is None:
            raise StoreConflict('NOT_FOUND')
        self.require_lease(row, lease_token)
        row.lease_until = datetime.now(timezone.utc) + timedelta(seconds=lease_seconds)
        self.session.flush()
        return row

    def save_artifact(self, *, need_id, kind, expected_revision, snapshot_id,
                      created_by, markdown=None, html_bytes=None, **fields):
        if kind not in ('prototype', 'document'):
            raise StoreConflict('INVALID_KIND')
        snapshot = self.session.get(StudioSnapshot, identifier(snapshot_id))
        if snapshot is None or snapshot.need_id != need_id:
            raise StoreConflict('BASE_MISMATCH')
        job_id, step_key = fields.get('job_id'), fields.get('step_key')
        if job_id and step_key:
            old = self.session.scalar(select(StudioArtifact).where(
                StudioArtifact.job_id == identifier(job_id), StudioArtifact.step_key == step_key))
            if old:
                return old
        for field in ('parent_id', 'source_proto_id'):
            if fields.get(field):
                ref = self.session.get(StudioArtifact, identifier(fields[field]))
                if ref is None or ref.need_id != need_id or (field == 'source_proto_id' and ref.kind != 'prototype'):
                    raise StoreConflict('BASE_MISMATCH')
                fields[field] = ref.id
        body = html_bytes if kind == 'prototype' else (markdown or '').encode()
        if not body or len(body) > (5 if kind == 'prototype' else 1) * 1024 * 1024:
            raise StoreConflict('INVALID_DELIVERABLE')
        self.advance_revision(need_id, expected_revision)
        version = (self.session.scalar(select(func.max(StudioArtifact.version)).where(
            StudioArtifact.need_id == need_id, StudioArtifact.kind == kind)) or 0) + 1
        row = StudioArtifact(need_id=need_id, kind=kind, version=version,
            snapshot_id=snapshot.id, created_by=created_by, markdown=markdown,
            html_bytes=html_bytes, byte_length=len(body),
            content_digest=hashlib.sha256(body).hexdigest(), **fields)
        self.session.add(row)
        self.session.flush()
        state = self.session.get(StudioNeedState, need_id)
        if kind == 'prototype':
            state.proto_head_id = row.id
        else:
            state.doc_head_id = row.id
        state.current_snapshot_id = snapshot.id
        self.session.flush()
        return row

    def bind_need(self, thread_id, need_id):
        from app.models.thread import Thread, ThreadStatus
        thread = self.session.scalar(select(Thread).where(
            Thread.id == identifier(thread_id)).with_for_update())
        if thread is None:
            raise StoreConflict('NOT_FOUND')
        if thread.need_id and thread.need_id != need_id:
            raise StoreConflict('BASE_MISMATCH')
        thread.need_id = need_id
        thread.status = ThreadStatus.open
        state = self.ensure_state(need_id)
        self.session.execute(update(StudioJob).where(StudioJob.thread_id == thread.id,
            StudioJob.status == 'queued').values(need_id=need_id))
        self.session.flush()
        return state

    def artifacts(self, need_id, kind=None):
        query = select(StudioArtifact).where(StudioArtifact.need_id == need_id)
        if kind:
            query = query.where(StudioArtifact.kind == kind)
        return list(self.session.scalars(query.order_by(StudioArtifact.created_at.desc(), StudioArtifact.id.desc())))
