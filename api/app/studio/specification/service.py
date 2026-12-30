from __future__ import annotations

import json
from pathlib import Path

from app.schemas.studio import Gap
from app.schemas.studio.ports import SpecRequest, SpecOutput
from app.services.doc_structure import validate_doc_structure


class SpecificationError(Exception):
    pass


class SpecificationService:
    def __init__(self, gateway):
        self.gateway = gateway

    def draft(self, request: SpecRequest) -> SpecOutput:
        prompt_path = Path(__file__).resolve().parents[4] / 'services/ai_engine/prompts/studio_spec/system.md'
        prompt = prompt_path.read_text()
        result = self.gateway.chat([
            {'role':'system','content':prompt},
            {'role':'user','content':json.dumps(request.model_dump(mode='json'), ensure_ascii=False)}
        ], max_tokens=6000, temperature=0.2)
        choices = result.get('choices') or []
        content = choices[0].get('message', {}).get('content') if choices else result.get('content')
        markdown = (content or '').strip()
        if not markdown:
            raise SpecificationError('EMPTY_DOCUMENT')
        if len(markdown.encode('utf-8')) > 1024 * 1024:
            raise SpecificationError('DOCUMENT_SIZE_LIMIT')
        gaps = [Gap(code='DOCUMENT_STRUCTURE',message=w,blocking=True)
                for w in validate_doc_structure(markdown)]
        for section in request.manual_sections:
            if section not in markdown:
                markdown += '\n\n' + section
        if request.pending:
            markdown += '\n\n## 待确认事项\n' + '\n'.join('- ' + x for x in request.pending)
            gaps.extend(Gap(code='PENDING_RULE',message=x,blocking=False) for x in request.pending)
        if not request.facts:
            gaps.append(Gap(code='NO_CONFIRMED_FACTS',message='尚无已确认业务事实',blocking=True))
        markdown += (
            '\n\n## 版本依据\n依据当前已确认业务规则与关联原型生成。'
            if request.source_proto_id
            else '\n\n## 版本依据\n未关联原型，依据当前讨论与已确认业务规则生成。'
        )
        refs = [str(f.source_message_id) for f in request.facts]
        if request.source_proto_id:
            refs.append(str(request.source_proto_id))
        return SpecOutput(markdown=markdown,gaps=gaps,used_refs=list(dict.fromkeys(refs)),
                          change_summary='根据确认规则修订规格' if request.previous_markdown else '根据确认规则生成规格')
