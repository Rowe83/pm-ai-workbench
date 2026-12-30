import importlib
from types import SimpleNamespace
import pytest


def policy():
    try:
        return importlib.import_module('app.studio.access.policy')
    except ModuleNotFoundError:
        pytest.fail('Studio access policy is missing')


def test_private_draft_visible_only_to_owner():
    m = policy()
    principal = m.Principal('reader', frozenset({'line-a'}))
    need = SimpleNamespace(owner_id='author', biz_line_id='line-a')
    assert not m.can_read_need(principal, need, 'draft')
    assert m.can_read_need(principal, need, 'review')
    assert not m.can_write_need(principal, need)


def test_business_line_grant_does_not_follow_untrusted_owner():
    m = policy()
    p = m.Principal('author', frozenset({'line-b'}))
    n = SimpleNamespace(owner_id='author', biz_line_id='line-a')
    assert not m.can_read_need(p, n, 'review')
    assert not m.can_write_need(p, n)
