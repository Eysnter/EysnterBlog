import logging
from app.middleware.chat_privacy import ChatAccessLogFilter, is_chat_private_path, install_chat_access_filter


def test_chat_route_privacy_is_exact_and_does_not_touch_other_requests():
    for value in ("/public/chat", "/public/chat/ws?token=fixture", "/api/chat/rooms/1/messages?q=fixture", "/api/v1/chat-admin/settings", "/api/v1/chat/admin/matrix", "https://example.invalid/api/chat/rooms"):
        assert is_chat_private_path(value), value
    for value in ("/public/chatter", "/api/v1/chatty", "/api/v1/articles?search=chat", "/public/friends", "https://[broken", "chat"):
        assert not is_chat_private_path(value), value


def test_access_filter_does_not_emit_query_or_tokens_for_chat_routes():
    filter_ = ChatAccessLogFilter()
    record = logging.LogRecord("uvicorn.access", logging.INFO, __file__, 1, '%s - "%s %s HTTP/%s" %s', ("fixture-peer", "GET", "/public/chat/rooms/1/messages?q=private-test", "1.1", 200), None)
    assert not filter_.filter(record)
    websocket = logging.LogRecord("uvicorn.error", logging.INFO, __file__, 1, '%s - "WebSocket %s" [accepted]', ("fixture-peer", "/public/chat/ws?token=fixture"), None)
    assert not filter_.filter(websocket)
    other = logging.LogRecord("uvicorn.access", logging.INFO, __file__, 1, '%s - "%s %s HTTP/%s" %s', ("fixture-peer", "GET", "/public/friends", "1.1", 200), None)
    assert filter_.filter(other)
    install_chat_access_filter()
    install_chat_access_filter()
    assert len([f for f in logging.getLogger("uvicorn.access").filters if isinstance(f, ChatAccessLogFilter)]) == 1