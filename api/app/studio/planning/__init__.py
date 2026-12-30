"""Gateway-backed planning with a closed set of executable actions."""
import json
from pathlib import Path
from typing import Any

from app.agents.prompt_loader import load_system_prompt

_PROMPT = Path(__file__).resolve().parents[4] / 'services/ai_engine/prompts/studio_planning/turn.yaml'
_INTENTS = {'discuss', 'clarify', 'record', 'create', 'revise', 'review_request'}
_SCOPES = {'visual', 'business', 'document', 'none'}
_STEPS = {'discuss', 'bind', 'prototype', 'document', 'propose'}


def plan_turn(gateway: Any, context: dict, text: str) -> dict:
    messages = [
        {'role': 'system', 'content': load_system_prompt(_PROMPT)},
        {'role': 'user', 'content': json.dumps({'context': context, 'text': text}, ensure_ascii=False)},
    ]
    for _ in range(2):
        response = gateway.chat(messages, temperature=0, max_tokens=1800)
        try:
            content = response['choices'][0]['message']['content']
            plan = json.loads(content)
            steps = plan.get('steps', [])
            valid = (plan.get('intent') in _INTENTS and plan.get('scope') in _SCOPES
                     and isinstance(steps, list) and len(steps) <= 5
                     and all(isinstance(s, str) and s in _STEPS for s in steps)
                     and len(steps) == len(set(steps)))
            if not valid:
                raise ValueError('Invalid plan')
            if 'prototype' in steps and 'document' in steps and steps.index('prototype') > steps.index('document'):
                raise ValueError('Invalid dependency order')
            if plan['intent'] in {'discuss', 'clarify'} and any(s != 'discuss' for s in steps):
                raise ValueError('Discussion cannot write artifacts')
            if not isinstance(plan.get('changes', []), list):
                raise ValueError('Invalid changes')
            return plan
        except (KeyError, IndexError, TypeError, ValueError):
            messages.append({'role': 'user', 'content': '请按系统中定义的 JSON 结构重新返回有效计划。'})
    return {'intent': 'clarify', 'scope': 'none', 'steps': [], 'changes': [],
            'question': '你希望先讨论方案，还是直接产出原型或需求规格？', 'sourceMessageIds': []}
