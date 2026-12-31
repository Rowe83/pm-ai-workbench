import uuid
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.db import Base
import app.models
from app.studio.access.policy import Principal
from app.schemas.studio import Command

def test_command_replay_and_events():
    from app.studio.execution.service import submit_command, get_job_view, cancel_job
    engine=create_engine('sqlite://');Base.metadata.create_all(engine)
    with Session(engine) as db:
        tid=uuid.uuid4(); cid=uuid.uuid4()
        principal=Principal('u',frozenset())
        command=Command(command_id=cid,create=True,text='讨论一下',expected_revision=0)
        receipt=submit_command(db,principal,tid,command)
        assert receipt['status']=='queued'
        assert submit_command(db,principal,tid,command)==receipt
        view=get_job_view(db,principal,receipt['jobId'])
        assert view['latestSeq']==1
        assert cancel_job(db,principal,receipt['jobId'],1)['status']=='canceled'

def test_worker_discussion_keeps_need_unbound():
    from sqlalchemy.orm import sessionmaker
    from app.studio.execution.service import submit_command
    from app.studio.execution.worker import Worker
    from app.models.studio import StudioJob
    from app.models.thread import ThreadMessage
    engine=create_engine('sqlite://');Base.metadata.create_all(engine)
    factory=sessionmaker(engine)
    tid=uuid.uuid4()
    with factory.begin() as db:
        r=submit_command(db,Principal('u',frozenset()),tid,Command(
            command_id=uuid.uuid4(),create=True,text='分析影响',expected_revision=0))
    class Gateway:
        def chat(self,messages,**kw):
            return {'choices':[{'message':{'content':'讨论结果'}}]}
    worker=Worker(factory,Gateway(),planner=lambda g,c,t:{'intent':'discuss','steps':['discuss']})
    assert worker.run_once()
    with factory() as db:
        job=db.get(StudioJob,uuid.UUID(r['jobId']))
        assert job.status=='succeeded' and job.need_id is None
        assert db.get(ThreadMessage,job.assistant_message_id).content=='讨论结果'

def test_worker_missing_executor_fails_instead_of_fake_generation():
    from sqlalchemy.orm import sessionmaker
    from app.studio.execution.service import submit_command
    from app.studio.execution.worker import Worker
    from app.models.studio import StudioJob
    engine=create_engine('sqlite://');Base.metadata.create_all(engine);factory=sessionmaker(engine)
    with factory.begin() as db:
        r=submit_command(db,Principal('u',frozenset()),uuid.uuid4(),Command(
            command_id=uuid.uuid4(),create=True,text='画原型',expected_revision=0))
    worker=Worker(factory,None,planner=lambda g,c,t:{'intent':'create','steps':['bind','prototype']})
    assert worker.run_once()
    with factory() as db:
        job=db.get(StudioJob,uuid.UUID(r['jobId']))
        assert job.status=='failed' and job.error_code=='EXECUTOR_NOT_CONFIGURED'
