"""Bounded friend website probes and anonymous click aggregation.

No visitor request performs external HTTP. A scheduled job or authenticated admin
refresh records a snapshot; all public reads return cached data. DNS answers are
checked once and pinned as the connection destination; TLS uses original hostname.
"""
from __future__ import annotations

import asyncio
import ipaddress
import ssl
import time
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urljoin, urlsplit
from uuid import UUID

import httpx
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.link import FriendClick, FriendHealthSample, Link

_PROBE_TIMEOUT = 6.0
_FAILURE_THRESHOLD = 3
_probe_lock = asyncio.Lock()
_click_buckets: dict[str, list[float]] = {}


class UnsafeProbeTarget(ValueError):
    """The destination cannot be independently validated as a public endpoint."""



def _is_public_ip(value: str) -> bool:
    try:
        ip = ipaddress.ip_address(value)
        if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
            ip = ip.ipv4_mapped
        return ip.is_global and not ip.is_multicast and not ip.is_unspecified
    except ValueError:
        return False


def _url_parts(raw: str):
    if not raw or len(raw) > 1000 or any(c.isspace() or ord(c) < 32 for c in raw):
        raise UnsafeProbeTarget("invalid URL")
    try:
        parsed = urlsplit(raw)
    except ValueError as exc:
        raise UnsafeProbeTarget("invalid URL") from exc
    if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username is not None or parsed.password is not None:
        raise UnsafeProbeTarget("invalid URL")
    host = parsed.hostname.encode("idna").decode("ascii").lower().rstrip(".")
    if "." not in host and ":" not in host:
        raise UnsafeProbeTarget("invalid hostname")
    if host.endswith((".local", ".internal", ".invalid")):
        raise UnsafeProbeTarget("non-public hostname")
    try:
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
    except ValueError as exc:
        raise UnsafeProbeTarget("invalid port") from exc
    if port != (443 if parsed.scheme == "https" else 80):
        raise UnsafeProbeTarget("disallowed port")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        if not _is_public_ip(host):
            raise UnsafeProbeTarget("non-public IP")
    return parsed, host, port


async def _resolve_public_ips(host: str, port: int) -> list[str]:
    try:
        infos = await asyncio.wait_for(
            asyncio.get_running_loop().getaddrinfo(host, port, type=1),timeout=1.5)
    except (OSError,TimeoutError) as exc:
        raise UnsafeProbeTarget("public DNS not confirmed") from exc
    addresses = list(dict.fromkeys(info[4][0] for info in infos))
    if not addresses or any(not _is_public_ip(addr) for addr in addresses):
        raise UnsafeProbeTarget("non-public DNS")
    return addresses


async def _request_headers(raw: str, method: str) -> tuple[int, dict[str, str]]:
    parsed, host, port = _url_parts(raw)
    addresses = await _resolve_public_ips(host, port)
    ssl_context = ssl.create_default_context() if parsed.scheme == "https" else None
    # Connect directly to a validated address. Never re-resolve the host during
    # connection or trust environment proxies; preserve SNI/certificate checks.
    last_error = None
    for address in addresses:
        writer = None
        try:
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(address, port, ssl=ssl_context,
                    server_hostname=host if ssl_context else None, limit=32768),
                timeout=2.5,
            )
            target = httpx.URL(raw).raw_path
            host_header = f"[{host}]" if ":" in host else host
            request = (
                method.encode("ascii") + b" " + target + b" HTTP/1.1\r\n"
                + b"Host: " + host_header.encode("ascii") + b"\r\n"
                + b"User-Agent: EysnterBlog-FriendProbe/1.0\r\n"
                + b"Accept: */*\r\nConnection: close\r\n\r\n"
            )
            writer.write(request)
            await writer.drain()
            head = await reader.readuntil(b"\r\n\r\n")
            lines = head.decode("iso-8859-1").split("\r\n")
            first = lines[0].split()
            if len(first) < 2 or first[0] not in ("HTTP/1.0", "HTTP/1.1") or not first[1].isdigit():
                raise ValueError("malformed HTTP response")
            status = int(first[1])
            if not 100 <= status <= 599:
                raise ValueError("invalid HTTP status")
            headers = {}
            for line in lines[1:]:
                key, sep, val = line.partition(":")
                if sep:
                    headers[key.strip().lower()] = val.strip()
            return status, headers
        except (OSError, TimeoutError, ValueError, asyncio.IncompleteReadError) as exc:
            last_error = exc
        finally:
            if writer is not None:
                writer.close()
    raise OSError("site connection failed") from last_error


async def _follow_public_redirects(url: str) -> tuple[int, int]:
    start = time.monotonic()
    method = "HEAD"
    for _ in range(4):
        status, headers = await _request_headers(url, method)
        if status in (405, 501) and method == "HEAD":
            method = "GET"
            status, headers = await _request_headers(url, method)
        if status in (301, 302, 303, 307, 308):
            location = headers.get("location")
            if not location:
                break
            url = urljoin(url, location)
            continue
        return status, max(1, round((time.monotonic() - start) * 1000))
    raise ValueError("redirect limit")


async def safe_public_text(client: httpx.AsyncClient, raw: str, max_bytes: int, timeout: float) -> tuple[int, str, str]:
    """Fetch RSS/homepage via direct validated IP while checking each redirect and TLS hostname."""
    async def read():
        url=raw
        for _ in range(4):
            parsed, host, port = _url_parts(url)
            addresses=await _resolve_public_ips(host,port)
            # Client has trust_env=False, verify=True and no keepalive across hosts.
            last_error=None
            for address in addresses:
                try:
                    target=httpx.URL(url).copy_with(host=address)
                    headers={"Host":f"[{host}]" if ":" in host else host,
                             "Accept-Encoding":"identity","Connection":"close"}
                    async with client.stream("GET",target,headers=headers,
                                             follow_redirects=False,extensions={"sni_hostname":host}) as response:
                        status=response.status_code
                        location=response.headers.get("location")
                        if status in (301,302,303,307,308) and location:
                            url=urljoin(url,location)
                            break
                        if response.headers.get("content-encoding","identity").casefold() not in ("identity",""):
                            # Never inflate untrusted compressed payloads into memory.
                            return (0,"","")
                        content=bytearray()
                        async for chunk in response.aiter_raw(chunk_size=16384):
                            if len(content)+len(chunk)>max_bytes:
                                return (0,"","")
                            content.extend(chunk)
                        return status,(response.headers.get("content-type") or "").lower(),content.decode(response.encoding or "utf-8",errors="replace")
                except (httpx.HTTPError,httpx.InvalidURL,ValueError,LookupError) as exc:
                    last_error=exc
                    continue
            else:
                raise OSError("public HTTPS fetch failed") from last_error
        raise ValueError("redirect limit")
    try:
        return await asyncio.wait_for(read(),timeout)
    except (OSError,ValueError,LookupError,TimeoutError,httpx.HTTPError,httpx.InvalidURL):
        return (0,"","")


async def _probe_one(url: str) -> dict[str, Any]:
    try:
        status, latency = await asyncio.wait_for(_follow_public_redirects(url), _PROBE_TIMEOUT)
        if 200 <= status < 400:
            state = "online" if latency < 1000 else "slow"
        elif status in (401, 403, 429):
            state = "restricted"
        else:
            state = "failed"
        return {"status": state, "latency_ms": latency, "http_status": status}
    except UnsafeProbeTarget:
        return {"status":"blocked","latency_ms":None,"http_status":None}
    except (ValueError, OSError, TimeoutError, asyncio.LimitOverrunError,httpx.InvalidURL):
        return {"status": "failed", "latency_ms": None, "http_status": None}


def snapshot_for(db: Session) -> dict[str, Any]:
    rows = db.query(FriendHealthSample).join(Link, Link.id == FriendHealthSample.link_id).filter(
        Link.is_active.is_(True), Link.url == FriendHealthSample.site_url
    ).all()
    newest = max((r.checked_at for r in rows), default=None)
    stale_before = datetime.utcnow() - timedelta(hours=24)
    items = {}
    for r in rows:
        stale = r.checked_at < stale_before
        status = "unknown" if stale else r.status
        items[str(r.link_id)] = {
            "status": status, "latency_ms": None if stale else r.latency_ms,
            "http_status": None if stale else r.http_status,
            "checked_at": r.checked_at.replace(tzinfo=timezone.utc).isoformat(),
            "stale": stale,
        }
    return {"checked_at": newest.replace(tzinfo=timezone.utc).isoformat() if newest else None,
            "cached": True, "items": items}


def _record_probe(row: FriendHealthSample, raw: dict[str, Any], checked_at: datetime):
    state = raw["status"]
    failures = (row.consecutive_failures or 0) + 1 if state == "failed" else 0
    row.consecutive_failures = failures
    row.status = ("offline" if failures >= _FAILURE_THRESHOLD else "unknown") if state == "failed" else state
    row.latency_ms = raw["latency_ms"]
    row.http_status = raw["http_status"]
    row.checked_at = checked_at


async def probe_friends_health(db: Session, force_refresh: bool = False) -> dict[str, Any]:
    async with _probe_lock:
        snap = snapshot_for(db)
        if snap["checked_at"]:
            age = datetime.now(timezone.utc) - datetime.fromisoformat(snap["checked_at"])
            if age.total_seconds() < (45 if force_refresh else 300):
                return snap
        rows = db.query(Link.id, Link.url).filter(Link.is_active.is_(True)).order_by(
            Link.sort_order.desc(), Link.id.asc()).limit(80).all()
        sem = asyncio.Semaphore(4)
        async def bounded(link_id, url):
            async with sem:
                return link_id, url, await _probe_one(url)
        results = await asyncio.gather(*(bounded(id_, url) for id_, url in rows))
        checked = datetime.utcnow()
        for link_id, url, raw in results:
            row = db.query(FriendHealthSample).filter_by(link_id=link_id).first()
            if row is None:
                row = FriendHealthSample(link_id=link_id, site_url=url, checked_at=checked)
                db.add(row)
            elif row.site_url != url:
                row.site_url = url
                row.consecutive_failures = 0
            _record_probe(row, raw, checked)
        db.commit()
        return {**snapshot_for(db), "cached": False}


def click_totals(db: Session) -> dict[int, dict[str, int]]:
    result = {}
    for link_id, owner, count in db.query(FriendClick.link_id, FriendClick.is_owner, func.count(FriendClick.id)).group_by(
        FriendClick.link_id, FriendClick.is_owner
    ).all():
        item = result.setdefault(link_id, {"visitor_clicks": 0, "owner_clicks": 0})
        item["owner_clicks" if owner else "visitor_clicks"] = count
    return result


def record_click(db: Session, link_id: int, event_id: str, *, owner: bool, bucket: str) -> bool:
    # Reject invalid IDs and manual unavailable links. Never trust client role.
    try:
        event_id = str(UUID(event_id))
    except (ValueError, TypeError):
        return False
    if db.query(FriendClick.id).filter_by(event_id=event_id).first():
        return True
    row = db.query(Link).filter_by(id=link_id, is_active=True).first()
    if not row or row.visibility_status == "temporarily_unavailable":
        return False
    try:
        parsed = urlsplit(row.url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username is not None:
            return False
    except ValueError:
        return False
    sample=db.query(FriendHealthSample).filter_by(link_id=link_id,site_url=row.url).first()
    if not owner and sample and sample.status=="offline" and sample.checked_at>=datetime.utcnow()-timedelta(hours=24):
        return False
    now = time.monotonic()
    if len(_click_buckets) > 1024:
        for k in list(_click_buckets):
            if not _click_buckets[k] or now - _click_buckets[k][-1] > 60:
                _click_buckets.pop(k, None)
        if len(_click_buckets) > 1024:
            return False
    key = f"{bucket}:{link_id}:{owner}"
    recent = [t for t in _click_buckets.get(key, []) if now - t < 60]
    # Local reverse proxy may be the single trusted peer for all visitors.
    # This is a global guard, not identity or a per-visitor quota.
    if len(recent) >= (30 if owner else 120):
        return False
    _click_buckets[key] = [*recent, now]
    db.add(FriendClick(event_id=event_id, link_id=link_id, is_owner=owner))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return bool(db.query(FriendClick.id).filter_by(event_id=event_id).first())
    return True
