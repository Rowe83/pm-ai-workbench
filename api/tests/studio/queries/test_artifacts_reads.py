"""E11 artifact list, E12 detail, E13 isolated preview bytes."""
import uuid


def _artifact_ids(client, path, params=None):
    r = client.get(path, params=params or {})
    assert r.status_code == 200, r.text
    body = r.json()
    return body, [(a['kind'], a['version']) for a in body['items']]


def test_artifact_list_orders_by_kind_version(alice):
    body, protos = _artifact_ids(alice, '/studio/needs/n_demo/artifacts',
                                  {'kind': 'prototype'})
    assert protos == [('prototype', 3), ('prototype', 2), ('prototype', 1)]
    assert body['nextCursor'] is None
    _, docs = _artifact_ids(alice, '/studio/needs/n_demo/artifacts',
                            {'kind': 'document'})
    assert docs == [('document', 3), ('document', 2), ('document', 1)]
    # cross-kind pages interleave strictly by creation time
    _, mixed = _artifact_ids(alice, '/studio/needs/n_demo/artifacts')
    assert mixed == [('document', 3), ('prototype', 3), ('document', 2),
                     ('document', 1), ('prototype', 2), ('prototype', 1)]


def test_artifact_list_pagination_and_cursor_binding(alice):
    seen = []
    cursor = None
    while True:
        params = {'limit': 2}
        if cursor:
            params['cursor'] = cursor
        body, kinds = _artifact_ids(alice, '/studio/needs/n_demo/artifacts', params)
        seen += kinds
        cursor = body['nextCursor']
        if not cursor:
            break
    assert len(seen) == len(set(seen)) == 6
    # a cursor bound to kind=prototype cannot be reused for the mixed list
    proto_cursor = alice.get('/studio/needs/n_demo/artifacts',
                             params={'kind': 'prototype', 'limit': 2}).json()['nextCursor']
    mixed = alice.get('/studio/needs/n_demo/artifacts',
                      params={'limit': 2, 'cursor': proto_cursor})
    assert mixed.status_code == 400
    assert mixed.json()['detail']['code'] == 'INVALID_CURSOR'
    assert alice.get('/studio/needs/n_demo/artifacts',
                     params={'kind': 'movie'}).status_code == 422


def test_artifact_list_authorization(alice, bob, carol):
    assert bob.get('/studio/needs/n_demo/artifacts').status_code == 404
    # readers in line may list the confirmed baseline
    assert carol.get('/studio/needs/n_demo/artifacts').status_code == 200
    # drafts never leak artifacts to non-owners
    assert carol.get('/studio/needs/n_draft/artifacts').status_code == 404
    assert bob.get('/studio/needs/n_draft/artifacts').status_code == 404
    mine = alice.get('/studio/needs/n_draft/artifacts')
    assert mine.status_code == 200 and mine.json()['items'] == []


def test_prototype_detail_is_metadata_only(alice):
    listing = alice.get('/studio/needs/n_demo/artifacts',
                        params={'kind': 'prototype'}).json()['items']
    p3 = next(a for a in listing if a['version'] == 3)
    r = alice.get('/studio/artifacts/' + p3['artifactId'])
    assert r.status_code == 200, r.text
    body = r.json()
    assert body['kind'] == 'prototype' and body['version'] == 3
    assert body['entry'] == 'index.html'
    assert body['byteLength'] == len(b'<html>P3</html>')
    assert body['previewAvailable'] is True
    assert body['markdown'] is None and body['gaps'] == []
    # executable html is never inlined in JSON
    assert 'P3</html>' not in r.text


def test_document_detail_returns_markdown_and_gaps(alice):
    listing = alice.get('/studio/needs/n_demo/artifacts',
                        params={'kind': 'document'}).json()['items']
    d3 = next(a for a in listing if a['version'] == 3)
    d2 = next(a for a in listing if a['version'] == 2)
    body = alice.get('/studio/artifacts/' + d3['artifactId']).json()
    assert body['markdown'] == '# 背景\nD3'
    assert {'code': 'RULE_MISSING', 'message': '缺少负净资产规则',
            'blocking': True} in body['gaps']
    assert body['previewAvailable'] is False and body['entry'] is None
    # d2 points at the superseded prototype snapshot: staleness surfaced
    older = alice.get('/studio/artifacts/' + d2['artifactId']).json()
    assert 'SNAPSHOT_BEHIND' in older['staleReasons']
    assert 'SOURCE_PROTO_BEHIND' in older['staleReasons']


def test_artifact_detail_authorization(alice, bob, carol):
    listing = alice.get('/studio/needs/n_demo/artifacts').json()['items']
    target = listing[0]['artifactId']
    assert bob.get('/studio/artifacts/' + target).status_code == 404
    assert carol.get('/studio/artifacts/' + target).status_code == 200
    assert alice.get('/studio/artifacts/' + str(uuid.uuid4())).status_code == 404
    # legacy artifact stays readable through the compat projection
    legacy = alice.get('/studio/needs/n_legacy/artifacts').json()['items']
    assert len(legacy) == 1
    detail = alice.get('/studio/artifacts/' + legacy[0]['artifactId']).json()
    assert detail['origin'] == 'legacy' and detail['previewAvailable'] is True


def test_preview_serves_immutable_bytes_with_isolation_headers(alice):
    listing = alice.get('/studio/needs/n_demo/artifacts',
                        params={'kind': 'prototype'}).json()['items']
    p3 = next(a for a in listing if a['version'] == 3)
    r = alice.get('/studio/artifacts/%s/preview' % p3['artifactId'])
    assert r.status_code == 200, r.text
    assert r.content == b'<html>P3</html>'
    assert r.headers['content-type'].startswith('text/html')
    assert r.headers['cache-control'] == 'no-store'
    assert r.headers['x-content-type-options'] == 'nosniff'
    assert "sandbox allow-scripts;" in r.headers['content-security-policy']
    assert "connect-src 'none'" in r.headers['content-security-policy']


def test_preview_denials(alice, bob):
    listing = alice.get('/studio/needs/n_demo/artifacts').json()['items']
    doc = next(a for a in listing if a['kind'] == 'document')
    assert alice.get('/studio/artifacts/%s/preview' % doc['artifactId']).status_code == 404
    assert alice.get('/studio/artifacts/%s/preview' % str(uuid.uuid4())).status_code == 404
    proto = next(a for a in listing if a['kind'] == 'prototype' and a['version'] == 1)
    assert bob.get('/studio/artifacts/%s/preview' % proto['artifactId']).status_code == 404


def test_preview_requires_bytes(alice, db):
    from app.models.studio import StudioArtifact, StudioSnapshot
    snap = StudioSnapshot(need_id='n_draft')
    db.add(snap)
    db.flush()
    empty = StudioArtifact(need_id='n_draft', kind='prototype', version=1,
                           snapshot_id=snap.id, origin='od', created_by='alice',
                           byte_length=0, content_digest='none')
    db.add(empty)
    db.commit()
    r = alice.get('/studio/artifacts/%s/preview' % empty.id)
    assert r.status_code == 404
