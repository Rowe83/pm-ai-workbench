"""Studio command and persistent event endpoints."""
import asyncio
import json
from uuid import UUID
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from app.db import get_db, SessionLocal
from app.schemas.studio import Command, CancelRequest, RetryRequest, WithdrawProposal
from app.studio.access.policy import Principal
from app.studio.store import StudioStore, StoreConflict
from app.studio.execution.service import (submit_command, get_job_view, cancel_job,
                                         retry_job, require_job, receipt, TERMINAL)

router=APIRouter(prefix='/studio',tags=['studio-jobs'])


def get_principal() -> Principal:
    raise HTTPException(401, detail={"code": "AUTH_REQUIRED", "message": "身份未配置",
                                     "retryable": False, "traceId": ""})


def error(exc):
    code=exc.code
    status=404 if code=='NOT_FOUND' else 429 if code=='QUEUE_FULL' else 409
    return HTTPException(status,detail={'code':code,'message':code,'retryable':False,
        'traceId':'','currentRevision':exc.current_revision})


@router.post('/threads/{thread_id}/commands',status_code=202)
def command(thread_id:UUID,body:Command | WithdrawProposal,db:Session=Depends(get_db),
            principal:Principal=Depends(get_principal),idempotency_key:str=Header(alias='Idempotency-Key')):
    if idempotency_key!=str(body.command_id):raise HTTPException(422,detail='KEY_MISMATCH')
    try:
        if isinstance(body, WithdrawProposal):
            result = withdraw_proposal(db, principal, thread_id, body)
        else:
            result = submit_command(db, principal, thread_id, body)
        db.commit()
        return result
    except StoreConflict as exc:
        db.rollback();raise error(exc)


def withdraw_proposal(db, principal, thread_id, body):
    from app.models.studio import StudioHistory, StudioJob, StudioProposal
    from app.models.thread import ThreadMessage, ThreadMessageRole
    from app.studio.review import ReviewService

    proposal = db.get(StudioProposal, body.proposal_id)
    if proposal is None or proposal.thread_id != thread_id or proposal.actor_id != principal.actor_id:
        raise StoreConflict('NOT_FOUND')
    service = ReviewService(db)
    state = service.state(proposal.need_id, principal.actor_id, thread_id)
    store = StudioStore(db)
    operation = 'withdraw_proposal'
    payload = body.model_dump(mode='json')
    old = store.get_receipt(principal.actor_id, str(body.command_id), operation, payload)
    if old is not None:
        return old
    if state.revision != body.expected_revision:
        raise StoreConflict('REVISION_CONFLICT', state.revision)
    service.withdraw(proposal.need_id, proposal.id, principal.actor_id)
    user = ThreadMessage(thread_id=thread_id, role=ThreadMessageRole.user, content="再改改")
    assistant = ThreadMessage(thread_id=thread_id, role=ThreadMessageRole.assistant,
                              content="已撤回评审提议，可以继续修改。")
    db.add_all([user, assistant])
    db.flush()
    job = StudioJob(thread_id=thread_id, need_id=proposal.need_id, actor_id=principal.actor_id,
                    user_message_id=user.id, assistant_message_id=assistant.id, input=payload,
                    base_revision=state.revision, status="succeeded", partial_text=assistant.content)
    db.add(job)
    db.flush()
    db.add(StudioHistory(need_id=proposal.need_id, actor_id=principal.actor_id,
                         action="review.withdrawn", reason="撤回评审提议",
                         thread_id=thread_id, message_id=user.id, job_id=job.id))
    store.append_event(job.id, "job.finished", {
        "status": "succeeded", "messageId": str(assistant.id),
        "resultIds": [], "errorCode": None, "retryable": False,
    })
    return store.save_receipt(principal.actor_id, str(body.command_id), operation,
                              payload, receipt(job), str(job.id))


@router.get('/jobs/{job_id}')
def read_job(job_id:UUID,db:Session=Depends(get_db),principal:Principal=Depends(get_principal)):
    try:return get_job_view(db,principal,job_id)
    except StoreConflict as exc:raise error(exc)


@router.post('/jobs/{job_id}/cancel',status_code=202)
def cancel(job_id:UUID,body:CancelRequest,db:Session=Depends(get_db),principal:Principal=Depends(get_principal)):
    try:
        result=cancel_job(db,principal,job_id,body.expected_attempt);db.commit();return result
    except StoreConflict as exc:
        db.rollback();raise error(exc)


@router.post('/jobs/{job_id}/retry',status_code=202)
def retry(job_id:UUID,body:RetryRequest,db:Session=Depends(get_db),principal:Principal=Depends(get_principal)):
    try:
        result=retry_job(db,principal,job_id,body.expected_attempt,body.step_id);db.commit();return result
    except StoreConflict as exc:
        db.rollback();raise error(exc)


@router.get('/jobs/{job_id}/events')
def events(job_id:UUID,request:Request,after:int=0,db:Session=Depends(get_db),
           principal:Principal=Depends(get_principal)):
    if after<0:raise HTTPException(400,detail='INVALID_CURSOR')
    try:require_job(db,principal,job_id)
    except StoreConflict as exc:raise error(exc)
    # Only retain the session factory, never the dependency's open connection.
    from sqlalchemy.orm import sessionmaker
    factory=sessionmaker(bind=db.get_bind())
    db.rollback()
    async def stream():
        cursor=after
        while not await request.is_disconnected():
            with factory() as session:
                try:job=require_job(session,principal,job_id)
                except StoreConflict:return
                batch=StudioStore(session).events(job_id,cursor)
                frames=[]
                for event in batch:
                    payload={'schema':1,'jobId':str(job_id),'seq':event.seq,
                        'type':event.type,'attempt':event.attempt,'stepId':None,'threadId':str(job.thread_id),
                        'needId':job.need_id,'revision':get_job_view(session,principal,job_id)['revision'],
                        'payload':event.payload}
                    frames.append('id: '+str(event.seq)+'\nevent: '+event.type+'\ndata: '+json.dumps(payload,ensure_ascii=False)+'\n\n')
                    cursor=event.seq
                done=job.status in TERMINAL and cursor>=job.latest_seq
            for frame in frames:yield frame
            if done:return
            yield ': heartbeat\n\n'
            await asyncio.sleep(1)
    return StreamingResponse(stream(),media_type='text/event-stream',
        headers={'Cache-Control':'no-cache','X-Accel-Buffering':'no'})
