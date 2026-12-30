from uuid import uuid4
import pytest
from app.schemas.studio.ports import SpecRequest, Fact


def request(**kw):return SpecRequest(snapshotId=uuid4(),facts=[Fact(text='新增客户以净资产定级',sourceMessageId=uuid4(),certainty='confirmed')],**kw)


def test_without_prototype_generates_spec_and_explicit_pending():
    from app.studio.specification import SpecificationService
    class Gateway:
        def chat(self,messages,**kwargs):
            assert '新增客户以净资产定级' in messages[1]['content']
            return {'content':'# 背景\n业务调整\n# 目标\n准确\n# 范围\n新增\n# 页面与交互概览\n配置\n# 验收要点\n规则生效'}
    r=SpecificationService(Gateway()).draft(request(pending=['负值处理待确认']))
    assert any(g.code=='PENDING_RULE' for g in r.gaps)
    assert '负值处理待确认' in r.markdown
    assert '未关联原型' in r.markdown


def test_empty_response_fails_without_fabricating_document():
    from app.studio.specification import SpecificationService, SpecificationError
    class Gateway:
        def chat(self,*args,**kwargs):return {'content':''}
    with pytest.raises(SpecificationError,match='EMPTY_DOCUMENT'):
        SpecificationService(Gateway()).draft(request())


def test_manual_sections_are_preserved_and_prototype_reference_is_exact():
    from app.studio.specification import SpecificationService
    class Gateway:
        def chat(self,*args,**kwargs):return {'content':'# 背景\n生成稿'}
    pid=uuid4()
    r=SpecificationService(Gateway()).draft(request(sourceProtoId=pid,manualSections=['## 人工条款\n禁止自动外发']))
    assert '## 版本依据' in r.markdown
    assert str(pid) not in r.markdown
    assert str(pid) in r.used_refs
    assert '禁止自动外发' in r.markdown
    assert any(g.blocking for g in r.gaps)
