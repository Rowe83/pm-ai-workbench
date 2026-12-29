from fastapi.testclient import TestClient


def test_gitlab_status_hides_token(client: TestClient) -> None:
    response = client.get("/api/v1/space/gitlab-status")
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"configured", "reachable", "detail"}
    assert "token" not in str(body).lower()
