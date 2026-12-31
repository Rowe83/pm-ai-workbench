"""Independent Studio worker. External ports are injected; absent ports fail closed."""
import logging
import time
import uuid
import threading
from sqlalchemy import select
from app.models.thread import ThreadMessage
from app.models.studio import StudioArtifact, StudioJob, StudioNeedState, StudioSnapshot, StudioThreadScope, StudioStep
from app.studio.store import StudioStore, StoreConflict
from app.studio.planning import plan_turn


logger = logging.getLogger(__name__)


class Worker:
    def __init__(self, factory, gateway, *, planner=plan_turn, design=None, spec=None, execute=None, discusser=None):
        self.factory=factory
        self.gateway=gateway
        self.planner=planner
        self.design=design
        self.spec=spec
        self.execute=execute
        self.discusser=discusser

    def run_once(self):
        with self.factory.begin() as db:
            store=StudioStore(db)
            store.recover_expired()
            self._resume_known_runs(db)
            job=store.claim_job()
            if not job:return False
            job_id,token=job.id,job.lease_token
            StudioStore(db).append_event(job.id,'job.started',{'status':'running'},lease_token=token)
            text=job.input.get('text','')
            history=list(db.scalars(select(ThreadMessage).where(ThreadMessage.thread_id==job.thread_id)
                .order_by(ThreadMessage.created_at,ThreadMessage.id)))
            user = db.get(ThreadMessage, job.user_message_id)
            queued_user_ids = set(db.scalars(select(StudioJob.user_message_id).where(
                StudioJob.thread_id == job.thread_id,
                StudioJob.predecessor_id == job.id,
            )))
            state = db.get(StudioNeedState, job.need_id) if job.need_id else None
            snapshot = db.get(StudioSnapshot, state.current_snapshot_id) if state and state.current_snapshot_id else None
            scope = db.get(StudioThreadScope, job.thread_id)
            context = {
                'threadId': str(job.thread_id), 'needId': job.need_id,
                'revision': state.revision if state else 0,
                'throughMessageId': str(user.id), 'bizCode': job.input.get('bizCode'),
                'bizLineId': str(scope.biz_line_id) if scope and scope.biz_line_id else None,
                'selectedRef': job.input.get('view'),
                'retryStepId': job.input.get('retryStepId'),
                'facts': snapshot.facts if snapshot else [],
                'pending': snapshot.pending if snapshot else [],
                'rejected': snapshot.rejected if snapshot else [],
                'heads': {
                    'prototype': str(state.proto_head_id) if state and state.proto_head_id else None,
                    'document': str(state.doc_head_id) if state and state.doc_head_id else None,
                },
                'recentMessages': [
                    {'id': str(m.id), 'role': m.role.value, 'content': m.content}
                    for m in history if m.content and m.created_at <= user.created_at
                    and m.id not in queued_user_ids
                ][-40:],
            }
            previous_plan = job.plan if job.input.get('retryStepId') else None
            if state:
                state.active_job_id = job.id
        stop_heartbeat=threading.Event()
        def heartbeat():
            while not stop_heartbeat.wait(10):
                try:
                    with self.factory.begin() as session:
                        StudioStore(session).renew_lease(job_id,token)
                except Exception:
                    return
        heartbeat_thread=threading.Thread(target=heartbeat,daemon=True)
        heartbeat_thread.start()
        try:
            plan = previous_plan or self.planner(self.gateway, context, text)
            with self.factory.begin() as db:
                job=db.get(StudioJob,job_id)
                StudioStore(db).require_lease(job,token)
                job.plan=plan
            if plan.get('intent') in {'discuss','clarify'}:
                answer=plan.get('question')
                if not answer:
                    if self.discusser:
                        answer=self.discusser(job_id,token,context,plan,text)
                    else:
                        reply=self.gateway.chat([{'role':m['role'],'content':m['content']} for m in context['recentMessages'] if m['role'] in {'user','assistant'}],max_tokens=1800)
                        answer=reply['choices'][0]['message']['content']
            elif self.execute:
                answer=self.execute(job_id,token,context,plan,self)
            else:
                raise StoreConflict('EXECUTOR_NOT_CONFIGURED')
            with self.factory.begin() as db:
                job=db.get(StudioJob,job_id)
                StudioStore(db).require_lease(job,token)
                results = list(db.scalars(select(StudioArtifact.id).where(StudioArtifact.job_id == job.id)))
                if job.cancel_requested:
                    job.status='canceled'
                else:
                    db.get(ThreadMessage,job.assistant_message_id).content=answer
                    job.partial_text=answer
                    job.status='succeeded'
                StudioStore(db).append_event(job_id,'job.finished',{'status':job.status,
                    'messageId':str(job.assistant_message_id),'resultIds':[str(result) for result in results],
                    'errorCode':None,'retryable':False})
                self._release(db,job)
        except Exception as exc:
            code = getattr(exc, 'code', None)
            if not isinstance(code, str) or not code.isupper():
                code = 'EXECUTION_FAILED'
                logger.exception('Studio job %s failed', job_id)
            else:
                logger.info('Studio job %s ended with %s', job_id, code)
            with self.factory.begin() as db:
                job=db.get(StudioJob,job_id)
                try:
                    StudioStore(db).require_lease(job,token)
                except StoreConflict:
                    return True
                if code == 'BIZ_LINE_REQUIRED':
                    message = '请先选择业务空间，再发送本次创作指令。'
                    db.get(ThreadMessage, job.assistant_message_id).content = message
                    job.partial_text = message
                    job.status = 'needs_input'
                    job.error_code = code
                    StudioStore(db).append_event(job.id, 'job.finished', {
                        'status': job.status, 'messageId': str(job.assistant_message_id),
                        'resultIds': [], 'errorCode': code, 'retryable': False,
                    })
                    self._release(db, job)
                    return True
                if code == 'UPSTREAM_UNKNOWN':
                    job.status = 'reconciling'
                    job.error_code = code
                    self._report_reconciling(db, job)
                    return True
                status = 'canceled' if job.cancel_requested else 'failed'
                result_ids = list(db.scalars(select(StudioArtifact.id).where(StudioArtifact.job_id == job.id)))
                job.status = 'partial' if status == 'failed' and result_ids else status
                job.error_code = code
                for step in db.scalars(select(StudioStep).where(
                    StudioStep.job_id == job.id, StudioStep.status == 'running'
                )):
                    step.status = status
                    step.error_code = code
                StudioStore(db).append_event(job_id,'job.finished',{'status':job.status,
                    'messageId':str(job.assistant_message_id),'resultIds':[str(result) for result in result_ids],
                    'errorCode':job.error_code,'retryable':True})
                self._release(db,job)
        finally:
            stop_heartbeat.set()
            heartbeat_thread.join(timeout=1)
        return True

    @staticmethod
    def _report_reconciling(db, job):
        StudioStore(db).append_event(job.id, 'step.progress', {
            'kind': 'reconcile', 'phase': 'reconciling', 'label': '正在核对上游任务状态',
        })

    @staticmethod
    def _resume_known_runs(db):
        from datetime import datetime, timezone, timedelta

        threshold = datetime.now(timezone.utc) - timedelta(seconds=15)
        jobs = db.scalars(select(StudioJob).where(
            StudioJob.status == 'reconciling',
            (StudioJob.lease_until.is_(None)) | (StudioJob.lease_until < threshold),
        ).with_for_update(skip_locked=True))
        for job in jobs:
            step = db.scalar(select(StudioStep).where(
                StudioStep.job_id == job.id, StudioStep.status == 'running',
            ).order_by(StudioStep.attempt.desc()).limit(1))
            if step and step.kind == 'design' and not step.upstream_run_id:
                continue
            if step:
                job.input = {**job.input, 'retryStepId': step.step_key}
            elif job.plan:
                job.input = {**job.input, 'retryStepId': 'execute'}
            job.status = 'queued'
            job.error_code = None

    @staticmethod
    def _release(db,job):
        state=db.get(StudioNeedState,job.need_id) if job.need_id else None
        if state and state.active_job_id==job.id:state.active_job_id=None
        for waiting in db.scalars(select(StudioJob).where(StudioJob.predecessor_id==job.id)):
            if job.status=='succeeded':waiting.predecessor_id=None
            else:
                waiting.status='needs_input'
                StudioStore(db).append_event(waiting.id,'job.finished',{'status':'needs_input',
                    'messageId':str(waiting.assistant_message_id),'resultIds':[],
                    'errorCode':'PREDECESSOR_FAILED','retryable':False})


def main():
    from app.studio.wiring import build_studio_worker

    logging.basicConfig(level=logging.INFO)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    worker = build_studio_worker()
    while True:
        if not worker.run_once():time.sleep(1)


if __name__=='__main__':main()
