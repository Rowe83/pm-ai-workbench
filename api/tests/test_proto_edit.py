from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _attach(client: TestClient, title: str = "Edit") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_tree_patch_stub_and_undo(client: TestClient) -> None:
    need_id = _attach(client, "Edit")
    client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "h5"},
    )
    before = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert before["pages"][0].get("tree")
    version_before = client.get(f"/api/v1/needs/{need_id}/proto").json()["version"]
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "调整结构", "pageId": before["pages"][0]["id"]},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["proto"]["version"] == version_before
    after = body["proto"]["document"]
    assert after.get("previousSnapshot") is not None
    assert after["previousSnapshot"].get("previousSnapshot") in (None, {})
    assert after["pages"][0]["tree"] != before["pages"][0]["tree"]
    assert body["change"]["text"] == "AI 调整了页面结构"
    assert body["assistant_text"] == "已按你的描述调整了页面结构。"

    undo = client.post(f"/api/v1/needs/{need_id}/proto/undo")
    assert undo.status_code == 200
    undo_body = undo.json()
    assert undo_body["proto"]["version"] == version_before
    restored = undo_body["proto"]["document"]
    assert restored.get("previousSnapshot") in (None, {})
    assert restored["pages"][0]["tree"] == before["pages"][0]["tree"]
    assert undo_body["change"]["text"] == "撤销上一次改稿"

    empty = client.post(f"/api/v1/needs/{need_id}/proto/undo")
    assert empty.status_code == 400
    assert empty.json()["detail"] == "PROTO_UNDO_EMPTY"


def test_props_patch_sets_snapshot_undoable(client: TestClient) -> None:
    need_id = _attach(client, "EditProps")
    gen = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"]
    el_id = gen["document"]["elements"][0]["id"]
    before_bg = (
        gen["document"]["elements"][0].get("props") or {}
    ).get("background")
    client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": el_id},
    )
    doc = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert doc.get("previousSnapshot")
    patched = next(e for e in doc["elements"] if e["id"] == el_id)
    assert patched["props"].get("background") == "#25a97a"

    client.post(f"/api/v1/needs/{need_id}/proto/undo")
    restored = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    restored_el = next(e for e in restored["elements"] if e["id"] == el_id)
    assert restored_el["props"].get("background") == before_bg
    assert restored.get("previousSnapshot") in (None, {})


def test_tree_patch_adds_list_item_without_replacing(
    client: TestClient,
) -> None:
    need_id = _attach(client, "AddListItem")
    client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "h5"},
    )
    before = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    before_items = _collect_list_items(before["pages"][1]["tree"])
    assert len(before_items) >= 1
    before_texts = [_item_label(item) for item in before_items]

    page_id = before["pages"][1]["id"]
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={
            "message": "新增列表项「希瓦小牛」",
            "pageId": page_id,
        },
    )
    assert res.status_code == 200, res.text
    after = res.json()["proto"]["document"]
    after_items = _collect_list_items(after["pages"][1]["tree"])
    assert len(after_items) == len(before_items) + 1
    after_texts = [_item_label(item) for item in after_items]
    for text in before_texts:
        assert text in after_texts
    assert "希瓦小牛" in after_texts
    assert "希瓦小牛" in (res.json().get("assistant_text") or "")


def _collect_list_items(node: dict) -> list[dict]:
    found: list[dict] = []
    if node.get("type") == "ListItem":
        found.append(node)
    for child in node.get("children") or []:
        if isinstance(child, dict):
            found.extend(_collect_list_items(child))
    return found


def _item_label(item: dict) -> str:
    props = item.get("props") or {}
    return str(props.get("text") or props.get("title") or item.get("id") or "")


def test_tree_patch_deletes_list_item(client: TestClient) -> None:
    need_id = _attach(client, "DeleteListItem")
    client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "h5"},
    )
    before = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    page = before["pages"][1]
    before_items = _collect_list_items(page["tree"])
    assert len(before_items) >= 2
    focus_el = before_items[0].get("bindElementId") or f"el-{before_items[0]['id']}"
    # Ensure bind exists after materialize path inside tree_patch.
    removed_label = _item_label(before_items[0])

    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={
            "message": "删除这一项",
            "pageId": page["id"],
            "focusElementId": focus_el,
        },
    )
    assert res.status_code == 200, res.text
    after_items = _collect_list_items(
        res.json()["proto"]["document"]["pages"][1]["tree"]
    )
    assert len(after_items) == len(before_items) - 1
    assert removed_label not in {_item_label(item) for item in after_items}


def test_tree_patch_moves_list_item_to_first(client: TestClient) -> None:
    need_id = _attach(client, "MoveListItem")
    client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "h5"},
    )
    before = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    page = before["pages"][1]
    before_items = _collect_list_items(page["tree"])
    assert len(before_items) >= 2
    second = before_items[1]
    focus_el = second.get("bindElementId") or f"el-{second['id']}"
    second_label = _item_label(second)

    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={
            "message": "把这项移到第一",
            "pageId": page["id"],
            "focusElementId": focus_el,
        },
    )
    assert res.status_code == 200, res.text
    after_items = _collect_list_items(
        res.json()["proto"]["document"]["pages"][1]["tree"]
    )
    assert len(after_items) == len(before_items)
    assert _item_label(after_items[0]) == second_label


def test_repair_add_list_item_when_model_rewrites_row() -> None:
    from app.agents.proto_tree_patch_agent import repair_add_list_item_if_needed

    tree = {
        "id": "root",
        "type": "PageShell",
        "children": [
            {
                "id": "list",
                "type": "List",
                "children": [
                    {
                        "id": "item-1",
                        "type": "ListItem",
                        "bindElementId": "el-item-1",
                        "props": {"text": "稳健增长1号", "title": "稳健增长1号"},
                    },
                    {
                        "id": "item-2",
                        "type": "ListItem",
                        "bindElementId": "el-item-2",
                        "props": {"text": "价值精选2号", "title": "价值精选2号"},
                    },
                ],
            }
        ],
    }
    page = {"id": "p1", "tree": tree}
    document = {"pages": [page], "elements": []}
    fake_out = {
        "targetNodeId": "item-2",
        "newSubtree": {
            "id": "item-2",
            "type": "ListItem",
            "bindElementId": "el-item-2",
            "props": {"text": "希瓦小牛", "title": "希瓦小牛"},
        },
        "elementsDelta": {"upsert": [], "removeIds": []},
        "change_text": "改文案",
        "assistant_text": "已改",
    }
    repaired = repair_add_list_item_if_needed(
        document,
        tree,
        page,
        fake_out,
        message="新增一条列表数据「希瓦小牛」",
        focus_node_id=None,
        focus_element_id="el-item-2",
    )
    assert repaired["targetNodeId"] == "list"
    assert repaired["newSubtree"]["type"] == "List"
    assert len(repaired["newSubtree"]["children"]) == 3
    labels = [
        (c.get("props") or {}).get("text")
        for c in repaired["newSubtree"]["children"]
    ]
    assert "稳健增长1号" in labels
    assert "价值精选2号" in labels
    assert "希瓦小牛" in labels


def test_tree_patch_layout_increases_gap(client: TestClient) -> None:
    need_id = _attach(client, "LayoutGap")
    client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "h5"},
    )
    before = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    page_id = before["pages"][1]["id"]
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "这个块间距大一点", "pageId": page_id},
    )
    assert res.status_code == 200, res.text
    assert "gap" in (res.json().get("assistant_text") or "")


def test_tree_patch_no_tree_400(client: TestClient, db_session: Session) -> None:
    from app.models.proto import Proto

    need_id = _attach(client, "NoTree")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    row = db_session.query(Proto).filter(Proto.need_id == need_id).one()
    doc = dict(row.document or {})
    pages = []
    for page in doc.get("pages") or []:
        p = dict(page)
        p.pop("tree", None)
        pages.append(p)
    doc["pages"] = pages
    row.document = doc
    db_session.commit()

    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "调整结构"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "PROTO_NO_TREE"


def test_tree_patch_final_403(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "x"},
    )
    assert res.status_code == 403
    assert res.json()["detail"] == "PROTO_FINAL"
