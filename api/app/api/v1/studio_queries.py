"""A09 studio read endpoints: threads, needs, artifacts, preview and resume.

Routes own commit and rollback. The router is mounted by A14 in the shared
api router; until then it is exercised directly by tests, the same way the
jobs and review routers are.
"""
from uuid import UUID
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from fastapi.responses import JSONResponse, Response
from sqlalchemy.orm import Session
from app.db import get_db
from app.schemas.studio import ResumeRequest
from app.studio.store import StoreConflict
from app.studio.queries import (artifact_detail, artifact_preview, list_artifacts,
                                list_history, list_needs, list_threads,
                                need_detail, resume_need, thread_view)
from app.api.v1.studio_jobs import get_principal

router = APIRouter(prefix='/studio', tags=['studio-queries'])

STATUS = {'INVALID_CURSOR': 400, 'AUTH_REQUIRED': 401, 'ACTION_DENIED': 403,
          'NOT_FOUND': 404, 'INVALID_INPUT': 422}


def fail(exc):
    detail = {'code': exc.code, 'message': exc.code, 'retryable': False, 'traceId': ''}
    if exc.current_revision is not None:
        detail['currentRevision'] = exc.current_revision
    raise HTTPException(STATUS.get(exc.code, 409), detail=detail)


@router.get('/threads')
def read_threads(q: str | None = None, cursor: str | None = None,
                 limit: int | None = None, db: Session = Depends(get_db),
                 principal=Depends(get_principal)):
    try:
        return list_threads(db, principal, q=q, cursor=cursor, limit=limit)
    except StoreConflict as exc:
        raise fail(exc)


@router.get('/threads/{thread_id}')
def read_thread(thread_id: UUID, before: str | None = None,
                message_id: UUID | None = Query(None, alias='messageId'),
                limit: int | None = None, db: Session = Depends(get_db),
                principal=Depends(get_principal)):
    try:
        return thread_view(db, principal, thread_id, before=before,
                           message_id=message_id, limit=limit)
    except StoreConflict as exc:
        raise fail(exc)


@router.get('/needs')
def read_needs(scope: str | None = None, stage: str | None = None,
               q: str | None = None,
               biz_code: str | None = Query(None, alias='bizCode'),
               cursor: str | None = None, limit: int | None = None,
               db: Session = Depends(get_db), principal=Depends(get_principal)):
    try:
        return list_needs(db, principal, scope=scope or 'tracked', stage=stage, q=q,
                          biz_code=biz_code, cursor=cursor, limit=limit)
    except StoreConflict as exc:
        raise fail(exc)


@router.get('/needs/{need_id}')
def read_need(need_id: str, db: Session = Depends(get_db),
              principal=Depends(get_principal)):
    try:
        return need_detail(db, principal, need_id)
    except StoreConflict as exc:
        raise fail(exc)


@router.get('/needs/{need_id}/history')
def read_history(need_id: str, cursor: str | None = None, limit: int | None = None,
                 db: Session = Depends(get_db), principal=Depends(get_principal)):
    try:
        return list_history(db, principal, need_id, cursor=cursor, limit=limit)
    except StoreConflict as exc:
        raise fail(exc)


@router.post('/needs/{need_id}/resume')
def resume(need_id: str, body: ResumeRequest | None = None,
           db: Session = Depends(get_db), principal=Depends(get_principal),
           key: UUID = Header(alias='Idempotency-Key')):
    try:
        result, created = resume_need(db, principal, need_id,
                                      body.preferred_thread_id if body else None,
                                      str(key))
        db.commit()
        return JSONResponse(content=result, status_code=201 if created else 200)
    except StoreConflict as exc:
        db.rollback()
        raise fail(exc)


@router.get('/needs/{need_id}/artifacts')
def read_artifacts(need_id: str, kind: str | None = None, cursor: str | None = None,
                   limit: int | None = None, db: Session = Depends(get_db),
                   principal=Depends(get_principal)):
    try:
        return list_artifacts(db, principal, need_id, kind=kind, cursor=cursor,
                              limit=limit)
    except StoreConflict as exc:
        raise fail(exc)


@router.get('/artifacts/{artifact_id}')
def read_artifact(artifact_id: UUID, db: Session = Depends(get_db),
                  principal=Depends(get_principal)):
    try:
        return artifact_detail(db, principal, artifact_id)
    except StoreConflict as exc:
        raise fail(exc)


@router.get('/artifacts/{artifact_id}/preview')
def read_preview(artifact_id: UUID, db: Session = Depends(get_db),
                 principal=Depends(get_principal)):
    try:
        # 原样下发不可变 HTML，并约束直接访问与 iframe 内的脚本权限。
        return Response(content=artifact_preview(db, principal, artifact_id),
                        media_type='text/html',
                        headers={'Cache-Control': 'no-store',
                                 'X-Content-Type-Options': 'nosniff',
                                 'Referrer-Policy': 'no-referrer',
                                 'Content-Security-Policy': "sandbox allow-scripts; default-src 'none'; "
                                 "script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
                                 "img-src data: blob:; font-src data:; connect-src 'none'; "
                                 "form-action 'none'; base-uri 'none'"})
    except StoreConflict as exc:
        raise fail(exc)
