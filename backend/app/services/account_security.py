"""Credential validation with fixed, non-sensitive errors."""
import re

from app.core.exceptions import ValidationException


def _valid_text(value: object, *, maximum: int) -> bool:
    return (
        isinstance(value, str) and 0 < len(value) <= maximum
        and not any(ord(c) < 32 or 127 <= ord(c) <= 159 or 0xD800 <= ord(c) <= 0xDFFF for c in value)
    )


def validate_username(value: object) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[\w.-]{3,50}", value):
        raise ValidationException("用户名须为 3–50 个字符，仅支持字母、数字、下划线、点和连字符")
    return value


def validate_new_password(value: object) -> str:
    if not _valid_text(value, maximum=128) or len(value) < 12 or not value.strip():
        raise ValidationException("新密码须为 12–128 个字符，且不能仅为空白")
    return value


def parse_account_change(raw: object) -> tuple[str, str | None, str | None]:
    # Reject unknown fields rather than permitting user_id/role injection.
    allowed = {"current_password", "username", "new_password"}
    if not isinstance(raw, dict) or set(raw) - allowed:
        raise ValidationException("请求包含无效字段")
    current = raw.get("current_password")
    if not _valid_text(current, maximum=1024):
        raise ValidationException("请输入当前密码")
    username = validate_username(raw["username"]) if "username" in raw else None
    password = validate_new_password(raw["new_password"]) if "new_password" in raw else None
    if username is None and password is None:
        raise ValidationException("请选择要修改的内容")
    return current, username, password