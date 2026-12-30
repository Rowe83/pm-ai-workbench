import importlib
import pytest


def planner():
    try:
        return importlib.import_module('app.studio.planning')
    except ImportError:
        pytest.fail('Planner is missing')


class Gateway:
    def __init__(self, content):
        self.content = content
        self.messages = []
    def chat(self, messages, **kwargs):
        self.messages = messages
        return {'choices': [{'message': {'content': self.content}}]}


def test_discussion_plan_never_invents_tool():
    m = planner()
    gateway = Gateway('{"intent":"discuss","scope":"none","steps":["discuss"],"changes":[]}')
    plan = m.plan_turn(gateway, {'recentMessages': []}, '有什么影响')
    assert plan['steps'] == ['discuss']


def test_invalid_external_action_is_replaced_by_clarification():
    m = planner()
    plan = m.plan_turn(Gateway('{"intent":"create","scope":"business","steps":["publish"]}'), {}, '帮我看看')
    assert plan['intent'] == 'clarify'
    assert plan['steps'] == []


def test_model_receives_explicit_version_and_user_context_as_data():
    m = planner()
    gateway = Gateway('{"intent":"create","scope":"document","steps":["document"],"changes":[]}')
    m.plan_turn(gateway, {'selectedRef': {'artifactId': 'old-version'}}, '按这版写规格')
    assert 'old-version' in gateway.messages[-1]['content']
