from uuid import UUID
from fastapi import APIRouter,Depends,Header,HTTPException
from sqlalchemy.orm import Session
from app.db import get_db
from app.schemas.studio import SaveDocument,ConfirmReview
from app.studio.store import StudioStore,StoreConflict
from app.studio.review import ReviewService
from app.studio.access import can_write_need
from app.models.need import Need
from app.api.v1.studio_jobs import get_principal,error

router=APIRouter(prefix='/studio',tags=['studio-review'])


def allowed(db,principal,need_id):
    need=db.get(Need,need_id)
    if need is None or not can_write_need(principal,need):raise StoreConflict('NOT_FOUND')


def artifact_result(row):
    return dict(artifactId=str(row.id),needId=row.need_id,kind=row.kind,version=row.version,
        parentId=str(row.parent_id) if row.parent_id else None,
        sourceProtoId=str(row.source_proto_id) if row.source_proto_id else None,
        snapshotId=str(row.snapshot_id),origin=row.origin,createdAt=row.created_at.isoformat(),
        createdBy=row.created_by,staleReasons=[])


@router.post('/needs/{need_id}/documents',status_code=201)
def save_document(need_id:str,body:SaveDocument,db:Session=Depends(get_db),principal=Depends(get_principal),key:UUID=Header(alias='Idempotency-Key')):
    store=StudioStore(db);payload=body.model_dump(mode='json')
    try:
        allowed(db,principal,need_id)
        operation='document:'+need_id
        old=store.get_receipt(principal.actor_id,str(key),operation,payload)
        if old is not None:return old
        row=ReviewService(db).save_document(need_id,body.thread_id,principal.actor_id,body.base_doc_id,body.expected_revision,body.markdown,fork=body.fork)
        result=artifact_result(row)
        store.save_receipt(principal.actor_id,str(key),operation,payload,result,str(row.id))
        db.commit();return result
    except StoreConflict as exc:
        db.rollback();raise error(exc)


@router.post('/needs/{need_id}/reviews',status_code=201)
def confirm_review(need_id:str,body:ConfirmReview,db:Session=Depends(get_db),principal=Depends(get_principal),key:UUID=Header(alias='Idempotency-Key')):
    from app.models.studio import StudioProposal,StudioNeedState
    store=StudioStore(db);payload=body.model_dump(mode='json')
    try:
        allowed(db,principal,need_id)
        operation='review:'+need_id
        old=store.get_receipt(principal.actor_id,str(key),operation,payload)
        if old is not None:return old
        proposal=db.get(StudioProposal,body.proposal_id)
        if proposal is None or proposal.thread_id!=body.thread_id:raise StoreConflict('NOT_FOUND')
        if (body.proto_id is not None and body.proto_id!=proposal.proto_id) or (body.doc_id is not None and body.doc_id!=proposal.doc_id):raise StoreConflict('BASE_MISMATCH')
        row=ReviewService(db).confirm(need_id,body.proposal_id,principal.actor_id,body.expected_revision)
        result={'review':dict(reviewId=str(row.id),number=row.number,snapshotId=str(row.snapshot_id),protoId=str(row.proto_id) if row.proto_id else None,docId=str(row.doc_id) if row.doc_id else None,confirmedBy=row.confirmed_by,confirmedAt=row.confirmed_at.isoformat()),'revision':db.get(StudioNeedState,need_id).revision}
        store.save_receipt(principal.actor_id,str(key),operation,payload,result,str(row.id))
        db.commit();return result
    except StoreConflict as exc:
        db.rollback();raise error(exc)
