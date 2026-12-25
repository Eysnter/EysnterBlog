"""SSRF-safe asynchronous friend link latency probe with in-memory TTL cache."""
from __future__ import annotations

import asyncio
import ipaddress
import socket
import time
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlsplit

import httpx
from sqlalchemy.orm import Session

from app.models.link import Link

_CACHE_TTL_SEC = 300.0
_REFRESH_COOLDOWN_SEC = 45.0
_cache: dict[str, Any] = {
    "checked_at": None,
    "ts": 0.0,
    "items": {},
}
_probe_lock = asyncio.Lock()


def _is_safe_public_url(raw: str) -> bool:
    try:
        parsed = urlsplit(raw or "")
        if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username:
            return False
        host = parsed.hostname.strip().lower()
        if host in ("localhost", "127.0.0.1", "0.0.0.0", "::1") or host.endswith((".local", ".internal", ".invalid")):
            return False
        try:
            ip = ipaddress.ip_address(host)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        except ValueError:
            pass
        return True
    except Exception:
        return False


async def _host_is_public(hostname: str) -> bool:
    loop = asyncio.get_running_loop()
    try:
        infos = await asyncio.wait_for(loop.getaddrinfo(hostname, None), timeout=1.5)
    except Exception:
        return False
    if not infos:
        return False
    for info in infos:
        addr = info[4][0]
        try:
            ip = ipaddress.ip_address(addr)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        except ValueError:
            return False
    return True


async def _probe_one(client: httpx.AsyncClient, link_id: int, url: str) -> tuple[str, dict[str, Any]]:
    if not _is_safe_public_url(url):
        return str(link_id), {"status": "offline", "latency_ms": None, "http_status": None}
    parsed = urlsplit(url)
    if not parsed.hostname or not await _host_is_public(parsed.hostname):
        return str(link_id), {"status": "offline", "latency_ms": None, "http_status": None}

    start = time.perf_counter()
    try:
        resp = await client.head(url)
        if resp.status_code in (405, 403, 501):
            start = time.perf_counter()
            resp = await client.get(url)
        elapsed_ms = max(1, int(round((time.perf_counter() - start) * 1000)))
        if 200 <= resp.status_code < 400:
            status = "online" if elapsed_ms <= 1200 else "slow"
        elif resp.status_code in (401, 403, 429):
            status = "slow"
        else:
            status = "offline"
        return str(link_id), {
            "status": status,
            "latency_ms": elapsed_ms,
            "http_status": resp.status_code,
        }
    except Exception:
        return str(link_id), {"status": "offline", "latency_ms": None, "http_status": None}


async def probe_friends_health(db: Session, force_refresh: bool = False) -> dict[str, Any]:
    now = time.time()
    age = now - float(_cache.get("ts") or 0.0)
    if _cache["checked_at"] and age < _CACHE_TTL_SEC and (not force_refresh or age < _REFRESH_COOLDOWN_SEC):
        return {
            "checked_at": _cache["checked_at"],
            "cached": True,
            "items": _cache["items"],
        }

    async with _probe_lock:
        now = time.time()
        age = now - float(_cache.get("ts") or 0.0)
        if _cache["checked_at"] and age < _CACHE_TTL_SEC and (not force_refresh or age < _REFRESH_COOLDOWN_SEC):
            return {
                "checked_at": _cache["checked_at"],
                "cached": True,
                "items": _cache["items"],
            }

        rows = (
            db.query(Link.id, Link.url)
            .filter(Link.is_active.is_(True))
            .order_by(Link.sort_order.desc(), Link.id.asc())
            .limit(80)
            .all()
        )
        sem = asyncio.Semaphore(8)

        async with httpx.AsyncClient(
            timeout=httpx.Timeout(3.5, connect=2.0),
            follow_redirects=True,
            max_redirects=3,
            headers={"User-Agent": "EysnterBlog-FriendProbe/1.0 (+https://blog.eysnter.cn)"},
        ) as client:
            async def bounded(lid: int, u: str):
                async with sem:
                    return await _probe_one(client, lid, u)

            results = await asyncio.gather(*(bounded(lid, u) for lid, u in rows))

        checked_at = datetime.now(timezone.utc).isoformat()
        items = dict(results)
        _cache["checked_at"] = checked_at
        _cache["ts"] = time.time()
        _cache["items"] = items
        return {
            "checked_at": checked_at,
            "cached": False,
            "items": items,
        }
