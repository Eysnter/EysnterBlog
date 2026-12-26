"""Keep chat credentials, search terms and message-related requests out of generic logs."""
from __future__ import annotations

import logging
from urllib.parse import urlsplit

CHAT_PREFIXES = ("/public/chat", "/api/v1/chat", "/api/v1/chat-admin", "/api/chat")


def is_chat_private_path(value: str) -> bool:
    if not isinstance(value, str):
        return False
    try:
        path = urlsplit(value).path.rstrip("/")
    except ValueError:
        return False
    return any(path == prefix or path.startswith(prefix + "/") for prefix in CHAT_PREFIXES)


class ChatAccessLogFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        # Uvicorn access records normally use (peer, method, full_path, version, status).
        args = record.args if isinstance(record.args, tuple) else ()
        if any(is_chat_private_path(arg) for arg in args if isinstance(arg, str)):
            return False
        # WS connection/rejection records use installed protocol-specific formats.
        # Reject only known route fragments, not generic unrelated server errors.
        message = str(record.msg)
        if any(prefix + "/" in message or prefix + "?" in message for prefix in CHAT_PREFIXES):
            return False
        return True


def install_chat_access_filter() -> None:
    for name in ("uvicorn.access", "uvicorn.error"):
        logger = logging.getLogger(name)
        if not any(isinstance(item, ChatAccessLogFilter) for item in logger.filters):
            logger.addFilter(ChatAccessLogFilter())