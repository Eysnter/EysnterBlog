from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
import pytest
from app.services.chat_runtime import install_chat_routes


def test_full_chat_route_registry_has_public_and_protected_routers():
    app = FastAPI()
    install_chat_routes(app)
    # FastAPI versions can keep included routers deferred instead of flattening
    # app.routes; the OpenAPI registry confirms the HTTP route contract.
    paths = app.openapi()["paths"]
    for path in (
        "/public/chat/settings", "/public/chat/rooms", "/public/chat/session",
        "/public/chat/rooms/{room_id}/messages", "/public/chat/attachments",
        "/public/chat/rooms/{room_id}/radio", "/public/chat/matrix/public-status",
        "/api/v1/chat-admin/settings", "/api/v1/chat/admin/matrix",
        "/api/v1/chat/rooms/{room_id}/radio/control",
        "/public/chat/profile/me", "/public/chat/profile/stats",
        "/public/chat/assistant/status", "/public/chat/assistant/ask",
        "/public/chat/push/config", "/public/chat/push/subscribe",
        "/public/chat/matrix/account/connect", "/api/v1/chat-admin/assistant/settings",
        "/api/v1/chat-admin/profiles/{identity_id}",
    ):
        assert path in paths, path
    for path, method, body in (
        ("/api/v1/chat-admin/settings", "GET", None),
        ("/api/v1/chat/admin/matrix", "GET", None),
        ("/api/v1/chat-admin/assistant/settings", "GET", None),
        ("/api/v1/chat-admin/profiles/1", "GET", None),
        ("/api/v1/chat/rooms/1/radio/control", "POST", {"action":"skip","request_id":"00000000-0000-4000-8000-000000000001"}),
    ):
        with TestClient(app) as client:
            result = client.request(method, path, json=body)
            assert result.status_code in (401, 403), (path, result.status_code)
    assert not paths["/public/chat/matrix/public-status"]["get"].get("security")
    # A request reached the actual WS handler and was rejected before accepting
    # any token (rather than merely checking a static path string).
    with TestClient(app) as client, pytest.raises(WebSocketDisconnect) as denied:
        with client.websocket_connect("/public/chat/ws", headers={"origin":"https://untrusted.invalid"}):
            pass
    assert denied.value.code == 4403
