"""Native comment moderation, avatar derivation, mood tagging, and rate limiting."""
from __future__ import annotations

import hashlib
import re
import time
from typing import Any
from urllib.parse import urlsplit

from sqlalchemy.orm import Session

from app.models.site_comment import SiteComment
from app.models.site_config import SiteConfig

MOOD_META: dict[str, dict[str, str]] = {
    "greeting": {"label": "来访打卡", "emoji": "✨"},
    "thanks": {"label": "表达感谢", "emoji": "❤️"},
    "question": {"label": "提问求助", "emoji": "💡"},
    "discuss": {"label": "交流讨论", "emoji": "💬"},
    "friend": {"label": "友链互动", "emoji": "🤝"},
    "cheer": {"label": "疯狂打call", "emoji": "🌟"},
}

_QQ_RE = re.compile(r"^([1-9]\d{4,10})@qq\.com$", re.IGNORECASE)
_RATE_BUCKETS: dict[str, list[float]] = {}
_LIKE_DEDUPE: set[str] = set()


def read_comment_settings(db: Session) -> dict[str, Any]:
    cfg = db.query(SiteConfig).first()
    raw = (cfg.appearance_settings if cfg and isinstance(cfg.appearance_settings, dict) else {}) or {}
    extras = raw.get("extras") if isinstance(raw.get("extras"), dict) else {}
    c = extras.get("comments") if isinstance(extras.get("comments"), dict) else {}
    blocked_raw = c.get("blockedKeywords") if isinstance(c.get("blockedKeywords"), str) else ""
    blocked = [w.strip().lower() for w in re.split(r"[,，\r\n]+", blocked_raw) if w.strip()]
    return {
        "enable": c.get("enable") is not False,
        "requireModeration": bool(c.get("requireModeration", False)),
        "guestbookWelcome": str(c.get("guestbookWelcome") or "欢迎来到 Eysnter 的星光留言板！无论路过打卡、交流技术、推荐好歌，还是想交换友链，都可以留下一句脚印 ✨").strip(),
        "blockedKeywords": blocked[:80],
        "siteName": (cfg.site_name if cfg and cfg.site_name else "Eysnter Blog"),
        "ownerAvatar": (cfg.profile_image if cfg and cfg.profile_image else ""),
    }


def resolve_avatar(email: str | None) -> str:
    cleaned = (email or "").strip().lower()
    if not cleaned:
        return ""
    qq = _QQ_RE.match(cleaned)
    if qq:
        return f"https://q1.qlogo.cn/g?b=qq&nk={qq.group(1)}&s=100"
    digest = hashlib.md5(cleaned.encode("utf-8")).hexdigest()
    return f"https://cravatar.cn/avatar/{digest}?d=identicon&s=100"


def sanitize_website(raw: str | None) -> str:
    val = (raw or "").strip()
    if not val:
        return ""
    if not re.match(r"^https?://", val, re.IGNORECASE):
        val = "https://" + val
    try:
        parsed = urlsplit(val)
        if parsed.scheme in ("http", "https") and parsed.hostname and not parsed.username:
            return val[:250]
    except ValueError:
        pass
    return ""


def detect_mood_tag(content: str, requested: str | None = None) -> str:
    if requested and requested in MOOD_META:
        return requested
    low = content.lower()
    if any(k in low for k in ("友链", "互链", "换链", "友人账")):
        return "friend"
    if any(k in low for k in ("谢谢", "感谢", "学到了", "帮大忙", "收藏了")):
        return "thanks"
    if any(k in low for k in ("请问", "怎么", "报错", "求助", "?", "？", "bug")):
        return "question"
    if any(k in low for k in ("打卡", "路过", "来访", "你好", "冒泡", "前排")):
        return "greeting"
    if any(k in low for k in ("好看", "太棒", "喜欢", "厉害", "绝了", "赞", "支持")):
        return "cheer"
    return "discuss"


def parse_ua_label(ua: str | None) -> str:
    s = (ua or "").lower()
    browser = "Browser"
    if "edg/" in s:
        browser = "Edge"
    elif "chrome/" in s and "safari/" in s:
        browser = "Chrome"
    elif "firefox/" in s:
        browser = "Firefox"
    elif "safari/" in s:
        browser = "Safari"
    os_name = ""
    if "windows" in s:
        os_name = "Windows"
    elif "iphone" in s or "ipad" in s:
        os_name = "iOS"
    elif "android" in s:
        os_name = "Android"
    elif "mac os" in s or "macintosh" in s:
        os_name = "macOS"
    elif "linux" in s:
        os_name = "Linux"
    return f"{browser} · {os_name}" if os_name else browser


def hash_ip(ip: str | None) -> str:
    raw = (ip or "unknown").strip()
    return hashlib.sha256(f"eysnter-comment-salt:{raw}".encode("utf-8")).hexdigest()[:32]


def check_rate_limit(ip_digest: str) -> str | None:
    now = time.time()
    bucket = [t for t in _RATE_BUCKETS.get(ip_digest, []) if now - t < 3600]
    if bucket and now - bucket[-1] < 12:
        return "发言太快啦，请稍等十几秒再发送下一条～"
    if len(bucket) >= 20:
        return "当前小时发言次数已达上限，请稍后再试。"
    bucket.append(now)
    _RATE_BUCKETS[ip_digest] = bucket
    return None


def check_like_once(comment_id: int, ip_digest: str) -> bool:
    key = f"{comment_id}:{ip_digest}"
    if key in _LIKE_DEDUPE:
        return False
    if len(_LIKE_DEDUPE) > 10000:
        _LIKE_DEDUPE.clear()
    _LIKE_DEDUPE.add(key)
    return True


def serialize_public_comment(row: SiteComment, replies: list[dict] | None = None) -> dict[str, Any]:
    mood = MOOD_META.get(row.mood_tag, MOOD_META["discuss"])
    return {
        "id": row.id,
        "page_key": row.page_key,
        "page_title": row.page_title or "",
        "parent_id": row.parent_id,
        "reply_to_nickname": row.reply_to_nickname or "",
        "nickname": row.nickname,
        "website": row.website or "",
        "avatar_url": row.avatar_url or "",
        "content": row.content,
        "mood_tag": row.mood_tag,
        "mood_label": mood["label"],
        "mood_emoji": mood["emoji"],
        "is_owner": bool(row.is_owner),
        "is_pinned": bool(row.is_pinned),
        "likes": int(row.likes or 0),
        "ua_label": row.ua_label or "",
        "created_at": (
            row.created_at.isoformat() + ("Z" if row.created_at.tzinfo is None else "")
            if row.created_at
            else ""
        ),
        **({"replies": replies} if replies is not None else {}),
    }


def serialize_admin_comment(row: SiteComment) -> dict[str, Any]:
    data = serialize_public_comment(row)
    data["email"] = row.email or ""
    data["status"] = row.status
    return data


def seed_initial_comments(db: Session) -> None:
    if db.query(SiteComment.id).first() is not None:
        return
    cfg = db.query(SiteConfig).first()
    owner_name = (cfg.site_name if cfg and cfg.site_name else "Eysnter").replace(" Blog", "").strip() or "Eysnter"
    owner_avatar = (cfg.profile_image if cfg and cfg.profile_image else "") or ""
    if "/api/v1/proxy/oss/site_images/" in owner_avatar:
        key = owner_avatar.split("/api/v1/proxy/oss/", 1)[1]
        owner_avatar = f"/media/assets/{key}/"
    welcome = SiteComment(
        page_key="guestbook",
        page_title="星光留言板",
        nickname=owner_name,
        avatar_url=owner_avatar,
        content="欢迎来到我的小站留言板 ✨ 无论你是偶然路过的旅人、技术同好，还是来互换友链的小伙伴，都欢迎在这里留下一句问候、建议或今天的心情！",
        mood_tag="greeting",
        is_owner=True,
        is_pinned=True,
        status="approved",
        likes=3,
        ua_label="站主寄语",
    )
    db.add(welcome)
    db.commit()
