import httpx
import pytest


def adapter(handler):
    from app.studio.design import OpenDesignRunAdapter
    return OpenDesignRunAdapter(httpx.Client(transport=httpx.MockTransport(handler), base_url='http://od'))


def test_submit_preserves_request_id_and_scope():
    from app.studio.design import Binding
    import json
    def handle(r):
        body = json.loads(r.content)
        assert body['clientRequestId'] == 'request-1'
        assert body['conversationId'] == 'conversation-1'
        assert 'assistantMessageId' not in body
        return httpx.Response(202, json={'runId': 'r1', 'conversationId': 'conversation-1'})
    assert adapter(handle).start(Binding('project-1', 'conversation-1'), 'request-1', 'draw', 'opencode', 'model')['runId'] == 'r1'


def test_export_requires_this_run_deliverable():
    from app.studio.design import Binding, DesignError
    a = adapter(lambda r: pytest.fail('invalid run must not export'))
    with pytest.raises(DesignError, match='NO_DELIVERABLE'):
        a.export(Binding('p', 'c'), {'status': 'succeeded', 'deliverableValid': False})


def test_export_accepts_dynamic_entry():
    from app.studio.design import Binding
    def handle(r):
        if r.url.path.endswith('/files'):
            return httpx.Response(200, json={'artifactManifest': {'entry': 'weather.html', 'status': 'complete'}, 'files': []})
        assert r.url.path.endswith('/export/html')
        return httpx.Response(200, content=b'<!doctype html><html><body>OK</body></html>', headers={'X-Open-Design-External-Dependencies': '0'})
    assert adapter(handle).export(Binding('p', 'c'), {'status':'succeeded','deliverableValid':True,'deliverableEntryFile':'weather.html'})[1] == 'weather.html'


def test_export_rejects_stale_entry():
    from app.studio.design import Binding, DesignError
    a = adapter(lambda r: httpx.Response(200, json={'artifactManifest':{'entry':'old.html','status':'complete'},'files':[]}))
    with pytest.raises(DesignError, match='ENTRY_MISMATCH'):
        a.export(Binding('p','c'), {'status':'succeeded','deliverableValid':True,'deliverableEntryFile':'new.html'})


def test_events_parse_multiline_and_resume():
    def handle(r):
        assert r.url.params['after'] == 'event-4'
        return httpx.Response(200, text=': ping\n\nid: event-5\nevent: status\ndata: {"status":\ndata: "running"}\n\n')
    assert list(adapter(handle).events('run', 'event-4')) == [('event-5','status',{'status':'running'})]


def test_transient_submit_failure_requires_reconciliation():
    from app.studio.design import Binding, DesignError
    def handle(r): raise httpx.ReadTimeout('lost response')
    with pytest.raises(DesignError, match='UPSTREAM_UNKNOWN'):
        adapter(handle).start(Binding('p','c'),'stable','draw','opencode','model')

@pytest.mark.parametrize('html,dep,code', [(b'<html><script src="https://bad"></script></html>','0','EXTERNAL_DEPENDENCY'),(b'<html></html>','1','EXTERNAL_DEPENDENCY'),(b'broken','0','INVALID_HTML')])
def test_html_validation(html, dep, code):
    from app.studio.design import validate_html, DesignError
    with pytest.raises(DesignError, match=code): validate_html(html, dep, 1024)


def test_run_polling_never_publishes_canceled_result():
    from app.studio.design.service import wait_for_result
    from app.studio.design import Binding, DesignError
    class Observer:
        def is_cancellation_requested(self): return True
        def on_progress(self,*args): pass
    requests=[]
    a=adapter(lambda r: requests.append(r.method) or httpx.Response(200,json={'status':'canceled'}))
    with pytest.raises(DesignError, match='CANCELED'):
        wait_for_result(a,Binding('p','c'),'r',Observer(),sleep=lambda _:None)
    assert requests == ['POST']


def test_design_port_reports_acceptance_and_hashes_output():
    from app.studio.design.service import DesignService
    from app.schemas.studio.ports import DesignRequest, Binding
    import uuid
    class Observer:
        accepted=[]
        def on_accepted(self,*args): self.accepted.append(args)
        def on_progress(self,*args): pass
        def is_cancellation_requested(self): return False
    observer=Observer()
    html=b'<html><body><input id="asset"><button>Calculate</button></body></html>'
    def handle(r):
        if r.url.path=='/api/runs':return httpx.Response(202,json={'runId':'r','conversationId':'c'})
        if r.url.path=='/api/runs/r':return httpx.Response(200,json={'status':'succeeded','deliverableValid':True,'deliverableEntryFile':'member.html'})
        if r.url.path.endswith('/files'):return httpx.Response(200,json={'files':[{'artifactManifest':{'entry':'member.html','status':'complete'}}]})
        return httpx.Response(200,content=html,headers={'X-Open-Design-External-Dependencies':'0'})
    req=DesignRequest(jobId=uuid.uuid4(),stepId='p1',attempt=1,requestId=uuid.uuid4(),needId='n1',snapshotId=uuid.uuid4(),brief='draw',binding=Binding(projectId='p',conversationId='c'))
    output=DesignService(adapter(handle),agent='claude',model='sonnet').design(req,observer)
    assert output.html_bytes==html
    assert len(output.content_digest)==64
    assert observer.accepted==[('r','c',None)]


def test_historical_base_requires_explicit_binding_proof():
    from app.studio.design.service import DesignService
    from app.studio.design import DesignError
    from app.schemas.studio.ports import DesignRequest, Binding
    import uuid
    req=DesignRequest(jobId=uuid.uuid4(),stepId='p',attempt=1,requestId=uuid.uuid4(),needId='n',snapshotId=uuid.uuid4(),brief='change',baseArtifactId=uuid.uuid4(),binding=Binding(projectId='p',conversationId='c'))
    with pytest.raises(DesignError,match='BASE_BINDING_UNVERIFIED'):
        DesignService(adapter(lambda r:pytest.fail('no network')),agent='claude',model='sonnet').design(req,None)
