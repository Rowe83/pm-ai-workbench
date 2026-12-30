"""Responses must validate against A01's frozen contract models."""
from app.schemas.studio import (ArtifactDetail, History, NeedDetail, NeedRow,
                                 Page, ResumeResult, ThreadSummary, ThreadView)


def test_responses_parse_back_into_contract_models(alice):
    import uuid
    thread = ThreadView.model_validate(_first_thread(alice))
    assert thread.messages and thread.messages[0].role
    threads_page = Page[ThreadSummary].model_validate(alice.get('/studio/threads').json())
    needs_page = Page[NeedRow].model_validate(alice.get('/studio/needs').json())
    assert needs_page.items[0].need_id == 'n_demo'
    detail = NeedDetail.model_validate(alice.get('/studio/needs/n_demo').json())
    assert detail.review.number == 1 and detail.resume_allowed is True
    history_page = Page[History].model_validate(
        alice.get('/studio/needs/n_demo/history').json())
    assert len(history_page.items) == 12
    artifacts_page = Page[ArtifactDetail].model_validate(
        alice.get('/studio/needs/n_demo/artifacts').json())
    assert artifacts_page.items[0].version == 3
    target = artifacts_page.items[0].artifact_id
    ArtifactDetail.model_validate(alice.get('/studio/artifacts/' + str(target)).json())
    resume = alice.post('/studio/needs/n_demo/resume', json={},
                        headers={'Idempotency-Key': str(uuid.uuid4())})
    result = ResumeResult.model_validate(resume.json())
    assert result.thread_id


def _first_thread(alice):
    from tests.studio.queries.conftest import T_MAIN
    return alice.get('/studio/threads/' + str(T_MAIN)).json()
