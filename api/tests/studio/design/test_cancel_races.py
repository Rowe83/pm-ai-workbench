import httpx
import pytest
from app.studio.design import Binding, DesignError, OpenDesignRunAdapter
from app.studio.design.service import wait_for_result


class Observer:
    def is_cancellation_requested(self): return False
    def on_progress(self,*args):pass


def test_terminal_failure_not_exported():
    a=OpenDesignRunAdapter(httpx.Client(base_url='http://od',transport=httpx.MockTransport(lambda r:httpx.Response(200,json={'status':'failed'}))))
    with pytest.raises(DesignError,match='DESIGN_FAILED'):wait_for_result(a,Binding('p','c'),'r',Observer())


def test_unexpected_scope_cannot_export():
    a=OpenDesignRunAdapter(httpx.Client(base_url='http://od',transport=httpx.MockTransport(lambda r:httpx.Response(200,json={'status':'succeeded','projectId':'other'}))))
    with pytest.raises(DesignError,match='UPSTREAM_SCOPE_MISMATCH'):wait_for_result(a,Binding('p','c'),'r',Observer())
