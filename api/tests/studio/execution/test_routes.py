import uuid
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.db import Base, get_db
import app.models
from app.api.v1.studio_jobs import router, get_principal
from app.studio.access.policy import Principal


def test_command_route_requires_identity_and_replays():
    engine=create_engine('sqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
    Base.metadata.create_all(engine)
    app=FastAPI();app.include_router(router)
    def db_override():
        with Session(engine) as db:yield db
    app.dependency_overrides[get_db]=db_override
    client=TestClient(app)
    tid=str(uuid.uuid4());key=str(uuid.uuid4())
    data={'commandId':key,'create':True,'text':'讨论规则','expectedRevision':0}
    headers={'Idempotency-Key':key}
    assert client.post('/studio/threads/'+tid+'/commands',json=data,headers=headers).status_code==401
    app.dependency_overrides[get_principal]=lambda:Principal('u',frozenset())
    r=client.post('/studio/threads/'+tid+'/commands',json=data,headers=headers)
    assert r.status_code==202,r.text
    job_id=r.json()['jobId']
    assert client.post('/studio/threads/'+tid+'/commands',json=data,headers=headers).json()==r.json()
    assert client.post('/studio/jobs/'+job_id+'/cancel',json={'expectedAttempt':1}).status_code==202
    sse=client.get('/studio/jobs/'+job_id+'/events')
    assert sse.status_code==200 and 'event: job.finished' in sse.text
    app.dependency_overrides[get_principal]=lambda:Principal('another',frozenset())
    assert client.get('/studio/jobs/'+job_id).status_code==404
