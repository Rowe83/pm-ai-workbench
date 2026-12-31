"""Review domain services. Authorization scope is checked by the API first.

All methods flush only. The caller commits review, receipt and message together.
"""
from datetime import datetime,timezone,timedelta
from sqlalchemy import select,func
from app.models.need import Need
from app.models.thread import Thread
from app.models.studio import StudioNeedState,StudioArtifact,StudioProposal,StudioReview,StudioHistory
from app.studio.store import StudioStore,StoreConflict,identifier


def utc(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


class ReviewService:
    def __init__(self,session):
        self.session=session
        self.store=StudioStore(session)

    def state(self,need_id,actor_id,thread_id=None):
        if thread_id is not None:
            thread=self.session.scalar(select(Thread).where(Thread.id==identifier(thread_id)).with_for_update())
            if thread is None or thread.need_id!=need_id:raise StoreConflict('NOT_FOUND')
        need=self.session.get(Need,need_id)
        if need is None or need.owner_id!=actor_id:raise StoreConflict('NOT_FOUND')
        state=self.session.scalar(select(StudioNeedState).where(StudioNeedState.need_id==need_id).with_for_update())
        if state is None:raise StoreConflict('NOT_FOUND')
        return state

    def refs(self,need_id,proto_id,doc_id):
        refs=[]
        for kind,value in [('prototype',proto_id),('document',doc_id)]:
            if value is not None:
                row=self.session.get(StudioArtifact,identifier(value))
                if row is None or row.need_id!=need_id or row.kind!=kind:raise StoreConflict('BASE_MISMATCH')
                if any(g.get('blocking') for g in row.gaps):raise StoreConflict('REVIEW_BLOCKED')
                refs.append(row)
        if not refs:raise StoreConflict('REVIEW_BLOCKED')
        if proto_id and doc_id:
            doc=next(r for r in refs if r.kind=='document')
            if doc.source_proto_id!=identifier(proto_id):raise StoreConflict('REVIEW_BLOCKED')
        return refs

    def propose(self,need_id,thread_id,actor_id,expected_revision,*,proto_id=None,doc_id=None):
        state=self.state(need_id,actor_id,thread_id)
        if state.revision!=expected_revision:raise StoreConflict('REVISION_CONFLICT',state.revision)
        refs=self.refs(need_id,proto_id,doc_id)
        if any(r.snapshot_id!=state.current_snapshot_id for r in refs):raise StoreConflict('REVIEW_BLOCKED')
        now=datetime.now(timezone.utc)
        for p in self.session.scalars(select(StudioProposal).where(StudioProposal.need_id==need_id,StudioProposal.actor_id==actor_id,StudioProposal.consumed_at.is_(None))):p.expires_at=now
        p=StudioProposal(need_id=need_id,thread_id=identifier(thread_id),actor_id=actor_id,snapshot_id=state.current_snapshot_id,proto_id=identifier(proto_id) if proto_id else None,doc_id=identifier(doc_id) if doc_id else None,base_revision=state.revision,expires_at=now+timedelta(minutes=30))
        self.session.add(p);self.session.flush();return p

    def confirm(self,need_id,proposal_id,actor_id,expected_revision):
        proposal=self.session.get(StudioProposal,identifier(proposal_id))
        if proposal is None or proposal.need_id!=need_id or proposal.actor_id!=actor_id:raise StoreConflict('NOT_FOUND')
        state=self.state(need_id,actor_id,proposal.thread_id)
        p=self.session.scalar(select(StudioProposal).where(StudioProposal.id==proposal.id).with_for_update())
        if p.consumed_at or utc(p.expires_at)<=datetime.now(timezone.utc) or state.revision!=p.base_revision:raise StoreConflict('PROPOSAL_STALE')
        if state.revision!=expected_revision:raise StoreConflict('REVISION_CONFLICT',state.revision)
        if state.active_job_id:raise StoreConflict('JOB_ACTIVE')
        self.refs(need_id,p.proto_id,p.doc_id)
        self.store.advance_revision(need_id,expected_revision)
        number=(self.session.scalar(select(func.max(StudioReview.number)).where(StudioReview.need_id==need_id)) or 0)+1
        r=StudioReview(need_id=need_id,number=number,proposal_id=p.id,snapshot_id=p.snapshot_id,proto_id=p.proto_id,doc_id=p.doc_id,confirmed_by=actor_id)
        self.session.add(r);self.session.flush()
        p.consumed_at=datetime.now(timezone.utc);state.review_id=r.id
        if state.stage in ('draft','unknown'):state.stage='review';state.stage_source='local'
        self.session.add(StudioHistory(need_id=need_id,actor_id=actor_id,thread_id=p.thread_id,action='review.confirmed',reason='用户明确确认评审版本',after_refs=[str(x) for x in [p.proto_id,p.doc_id] if x]))
        self.session.flush();return r

    def withdraw(self,need_id,proposal_id,actor_id):
        self.state(need_id,actor_id)
        p=self.session.get(StudioProposal,identifier(proposal_id))
        if p is None or p.need_id!=need_id or p.actor_id!=actor_id:raise StoreConflict('NOT_FOUND')
        p.expires_at=datetime.now(timezone.utc)
        self.session.flush()

    def save_document(self,need_id,thread_id,actor_id,base_doc_id,expected_revision,markdown,*,fork=False):
        from app.services.doc_structure import validate_doc_structure
        state=self.state(need_id,actor_id,thread_id)
        if state.active_job_id:raise StoreConflict('JOB_ACTIVE')
        base=self.session.get(StudioArtifact,identifier(base_doc_id))
        if base is None or base.need_id!=need_id or base.kind!='document':raise StoreConflict('BASE_MISMATCH')
        if not fork and base.id!=state.doc_head_id:raise StoreConflict('BASE_MISMATCH')
        if not markdown.strip():raise StoreConflict('INVALID_DELIVERABLE')
        gaps=[{'code':'DOCUMENT_STRUCTURE','message':x,'blocking':True} for x in validate_doc_structure(markdown)]
        row=self.store.save_artifact(need_id=need_id,kind='document',snapshot_id=base.snapshot_id,expected_revision=expected_revision,created_by=actor_id,markdown=markdown,parent_id=base.id,source_proto_id=base.source_proto_id,origin='manual',gaps=gaps)
        self.session.add(StudioHistory(need_id=need_id,actor_id=actor_id,thread_id=identifier(thread_id),action='document.saved',reason='人工修订',before_refs=[str(base.id)],after_refs=[str(row.id)]))
        self.session.flush();return row
