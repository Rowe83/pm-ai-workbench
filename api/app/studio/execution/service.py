"""Command admission and job lifecycle; callers own transaction boundaries."""
import uuid
from datetime import datetime, timedelta, timezone
from sqlalchemy import select
from app.models.thread import Thread, ThreadMessage, ThreadMessageRole
from app.models.need import Need
from app.models.biz_line import BizLine, BizLineStatus
from app.models.studio import StudioJob, StudioThreadScope, StudioNeedState, StudioStep, StudioArtifact
from app.studio.store import StudioStore, StoreConflict, identifier
from app.studio.access.policy import can_write_need

TERMINAL = {'succeeded','failed','partial','canceled','needs_input'}


def receipt(job):
    return {'jobId':str(job.id),'threadId':str(job.thread_id),
        'messageId':str(job.assistant_message_id),'needId':job.need_id,
        'attempt':job.attempt,'status':job.status,'latestSeq':job.latest_seq}


def require_job(db, principal, job_id):
    job=db.scalar(select(StudioJob).where(StudioJob.id==identifier(job_id)).with_for_update())
    if job is None or job.actor_id != principal.actor_id:
        raise StoreConflict('NOT_FOUND')
    if job.need_id:
        need=db.get(Need,job.need_id)
        if need is None or not can_write_need(principal,need):
            raise StoreConflict('NOT_FOUND')
    return job


def submit_command(db, principal, thread_id, command):
    store=StudioStore(db)
    body=command.model_dump(mode='json',by_alias=True)
    key=str(command.command_id)
    previous=store.get_receipt(principal.actor_id,key,'command',body)
    if previous is not None:return previous
    line = None
    if command.biz_code:
        line = db.scalar(select(BizLine).where(
            BizLine.code == command.biz_code, BizLine.status == BizLineStatus.active))
        if line is None or str(line.id) not in principal.allowed_biz_line_ids:
            raise StoreConflict('BIZ_LINE_REQUIRED')
    tid=identifier(thread_id)
    thread=db.scalar(select(Thread).where(Thread.id==tid).with_for_update())
    if thread is None:
        if not command.create:raise StoreConflict('NOT_FOUND')
        thread=Thread(id=tid,title=command.text[:80])
        db.add(thread);db.flush()
        db.add(StudioThreadScope(thread_id=tid,owner_id=principal.actor_id,
                                 biz_line_id=line.id if line else None))
    elif command.create:
        raise StoreConflict('BASE_MISMATCH')
    else:
        scope=db.get(StudioThreadScope,tid)
        if scope is None or scope.owner_id!=principal.actor_id:raise StoreConflict('NOT_FOUND')
        if line is not None and thread.need_id is None:
            scope.biz_line_id = line.id
    state=None
    if thread.need_id:
        need=db.get(Need,thread.need_id)
        if not can_write_need(principal,need):raise StoreConflict('NOT_FOUND')
        store.ensure_state(need.id,stage='unknown')
        state=db.scalar(select(StudioNeedState).where(StudioNeedState.need_id==need.id).with_for_update())
        if state.revision!=command.expected_revision:raise StoreConflict('REVISION_CONFLICT',state.revision)
    elif command.expected_revision!=0:raise StoreConflict('REVISION_CONFLICT',0)
    query=select(StudioJob).where(StudioJob.status.not_in(TERMINAL))
    query=query.where(StudioJob.need_id==thread.need_id) if thread.need_id else query.where(StudioJob.thread_id==tid)
    active=list(db.scalars(query))
    if active and command.queue_policy!='afterActive':raise StoreConflict('JOB_ACTIVE')
    if len(active)>=2:raise StoreConflict('QUEUE_FULL')
    if command.view:
        artifact=db.get(StudioArtifact,command.view.artifact_id)
        if not artifact or artifact.need_id!=thread.need_id:raise StoreConflict('BASE_MISMATCH')
    timestamp = datetime.now(timezone.utc)
    user=ThreadMessage(thread_id=tid,role=ThreadMessageRole.user,content=command.text,
                       created_at=timestamp)
    assistant=ThreadMessage(thread_id=tid,role=ThreadMessageRole.assistant,content='',
                            created_at=timestamp + timedelta(microseconds=1))
    db.add_all([user,assistant]);db.flush()
    job=StudioJob(thread_id=tid,need_id=thread.need_id,actor_id=principal.actor_id,
        user_message_id=user.id,assistant_message_id=assistant.id,input=body,
        base_revision=command.expected_revision,predecessor_id=active[0].id if active else None)
    db.add(job);db.flush()
    store.append_event(job.id,'job.queued',{'status':'queued'})
    if state and not active:state.active_job_id=job.id
    db.flush()
    return store.save_receipt(principal.actor_id,key,'command',body,receipt(job),str(job.id))


def get_job_view(db,principal,job_id):
    job=require_job(db,principal,job_id)
    state=db.get(StudioNeedState,job.need_id) if job.need_id else None
    steps=list(db.scalars(select(StudioStep).where(StudioStep.job_id==job.id)))
    return {**receipt(job),'revision':state.revision if state else 0,
        'steps':[{'stepId':s.step_key,'kind':s.kind,'status':s.status,'attempt':s.attempt,
                  'artifactId':str(s.output_id) if s.output_id else None,'errorCode':s.error_code} for s in steps],
        'results':[],'retryable':job.status in {'failed','partial','canceled'},
        'errorCode':job.error_code,'partialText':job.partial_text,
        'predecessorJobId':str(job.predecessor_id) if job.predecessor_id else None}


def cancel_job(db,principal,job_id,attempt):
    job=require_job(db,principal,job_id)
    if job.attempt!=attempt:raise StoreConflict('BASE_MISMATCH')
    if job.status not in TERMINAL:
        job.cancel_requested=True
        job.status='canceled' if job.status=='queued' else 'canceling'
        if job.status=='canceled':
            StudioStore(db).append_event(job.id, 'job.finished', {
                'status': 'canceled', 'messageId': str(job.assistant_message_id),
                'resultIds': [], 'errorCode': None, 'retryable': True,
            })
            state = db.get(StudioNeedState, job.need_id) if job.need_id else None
            if state and state.active_job_id == job.id:
                state.active_job_id = None
    db.flush()
    return get_job_view(db,principal,job.id)


def retry_job(db,principal,job_id,attempt,step_id):
    job=require_job(db,principal,job_id)
    if job.attempt!=attempt or job.status not in {'failed','partial','canceled'}:raise StoreConflict('BASE_MISMATCH')
    matching=list(db.scalars(select(StudioStep).where(StudioStep.job_id==job.id,StudioStep.step_key==step_id)))
    if matching and all(step.status=='succeeded' for step in matching):raise StoreConflict('BASE_MISMATCH')
    if not matching and step_id not in {'plan','execute'}:raise StoreConflict('BASE_MISMATCH')
    job.input={**job.input,'retryStepId':step_id}
    state=db.get(StudioNeedState,job.need_id) if job.need_id else None
    completed = list(db.scalars(select(StudioArtifact).where(StudioArtifact.job_id == job.id)))
    if state:
        last_revision = job.base_revision + len(completed)
        if state.revision != last_revision:
            raise StoreConflict('BASE_MISMATCH')
        if state.active_job_id and state.active_job_id != job.id:
            raise StoreConflict('JOB_ACTIVE')
        state.active_job_id = job.id
    job.status='queued';job.attempt+=1;job.cancel_requested=False;job.error_code=None
    job.lease_token=None;job.lease_until=None
    StudioStore(db).append_event(job.id,'job.queued',{'status':'queued'})
    db.flush()
    return receipt(job)
