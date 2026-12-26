"""友人账数据库增量迁移 + 朋友圈 RSS/Atom 聚合抓取服务"""

from __future__ import annotations

import asyncio
import email.utils
import html
import ipaddress
import logging
import re
import socket
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urljoin, urlsplit

from sqlalchemy import desc, inspect, text
from sqlalchemy.orm import Session

from app.models.base import Base
from app.models.link import FriendApplication, FriendCircleArticle, FriendHealthSample, FriendClick, Link
from app.models.site_config import SiteConfig
from app.services.minio_service import to_proxy_url
from app.services.published_articles import published

try:
    import httpx
except Exception:  # pragma: no cover - fallback when httpx unavailable
    httpx = None

logger = logging.getLogger(__name__)

DEFAULT_FEED_PATHS = (
    "rss.xml",
    "atom.xml",
    "feed.xml",
    "feed",
    "index.xml",
    "rss",
)

USER_AGENT = (
    "Mozilla/5.0 (compatible; EysnterBlogFriendCircle/1.0; +https://blog.eysnter.cn/)"
)

MAX_ITEMS_PER_FRIEND = 10
MAX_OWN_ARTICLES = 8
FETCH_TIMEOUT_SECONDS = 8.0
MAX_FEED_BYTES = 1_500_000


def ensure_friend_schema(engine) -> None:
    """幂等确保 links 扩展列及 friend_applications / friend_circle_articles 表存在。"""
    Base.metadata.create_all(
        engine,
        tables=[
            FriendApplication.__table__,
            FriendCircleArticle.__table__,
            FriendHealthSample.__table__,
            FriendClick.__table__,
        ],
    )
    insp = inspect(engine)
    if "links" not in insp.get_table_names():
        return
    existing = {col["name"] for col in insp.get_columns("links")}
    add_columns = [
        ("rss_url", "VARCHAR(500) NULL COMMENT 'RSS/Atom订阅地址'"),
        ("is_recommended", "TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否推荐友链'"),
        ("recommendation_tier", "VARCHAR(20) NULL"),
        ("recommendation_reason", "VARCHAR(300) NULL"),
        ("visibility_status", "VARCHAR(30) NULL"),
        ("unavailable_since", "DATETIME NULL"),
        ("is_mutual", "TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否已互链'"),
        ("rss_status", "VARCHAR(30) NULL COMMENT 'RSS抓取状态'"),
        ("rss_error", "VARCHAR(300) NULL COMMENT 'RSS错误信息'"),
        ("rss_feed_url", "VARCHAR(500) NULL COMMENT '发现的Feed地址'"),
        ("last_article_at", "DATETIME NULL COMMENT '最新文章发布时间'"),
        ("last_rss_sync_at", "DATETIME NULL COMMENT '最近RSS抓取时间'"),
    ]
    with engine.begin() as conn:
        for col_name, col_ddl in add_columns:
            if col_name not in existing:
                try:
                    conn.execute(text(f"ALTER TABLE links ADD COLUMN {col_name} {col_ddl}"))
                    logger.info("已为 links 表添加列: %s", col_name)
                except Exception as exc:
                    logger.warning("添加列 links.%s 跳过: %s", col_name, exc)


def normalize_url_key(raw: str) -> str:
    """将 URL 归一化以便去重和状态查询（忽略协议大小写、尾部斜杠）。"""
    s = (raw or "").strip()
    if not s:
        return ""
    try:
        parsed = urlsplit(s)
        host = (parsed.hostname or "").lower()
        path = (parsed.path or "").rstrip("/")
        return f"{host}{path}"
    except Exception:
        return s.lower().rstrip("/")


_BLOCKED_NETWORKS = (
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
)
_FAKE_IP_NETWORK = ipaddress.ip_network("198.18.0.0/15")


def _is_blocked_ip(ip_obj) -> bool:
    """拦截回环、内网、云元数据 IP，同时放行代理 TUN 虚拟 Fake-IP (198.18.0.0/15)。"""
    if ip_obj.version == 4 and ip_obj in _FAKE_IP_NETWORK:
        return False
    return any(ip_obj in net for net in _BLOCKED_NETWORKS) or ip_obj.is_multicast


def is_safe_public_url(raw: str, *, allow_resolve: bool = False) -> bool:
    """校验外部公开 HTTP/HTTPS URL，拒绝内网/回环/非 HTTP 协议以防 SSRF。"""
    s = (raw or "").strip()
    if not s or len(s) > 1000 or any(ch.isspace() for ch in s):
        return False
    try:
        parsed = urlsplit(s)
    except ValueError:
        return False
    if parsed.scheme not in ("http", "https"):
        return False
    if parsed.username or parsed.password:
        return False
    host = (parsed.hostname or "").strip().lower()
    if not host or "." not in host:
        return False
    if host in ("localhost", "localhost.localdomain") or host.endswith(".local"):
        return False
    try:
        ip = ipaddress.ip_address(host)
        if _is_blocked_ip(ip):
            return False
    except ValueError:
        pass
    if allow_resolve:
        try:
            infos = socket.getaddrinfo(host, None)
            for info in infos:
                addr = info[4][0]
                ip = ipaddress.ip_address(addr)
                if _is_blocked_ip(ip):
                    return False
        except Exception:
            # DNS 偶发失败交给请求阶段处理，不在这里误杀合法站点
            pass
    return True


def _strip_html(raw: str, max_len: int = 180) -> str:
    if not raw:
        return ""
    cleaned = html.unescape(raw)
    cleaned = re.sub(r"<script[\s\S]*?</script>", " ", cleaned, flags=re.I)
    cleaned = re.sub(r"<style[\s\S]*?</style>", " ", cleaned, flags=re.I)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) > max_len:
        cleaned = cleaned[:max_len].rstrip() + "…"
    return cleaned


def _parse_datetime(raw: Optional[str]) -> Optional[datetime]:
    if not raw:
        return None
    s = raw.strip()
    if not s:
        return None
    dt: Optional[datetime] = None
    # 1. RFC 2822 (RSS pubDate)
    try:
        parsed = email.utils.parsedate_to_datetime(s)
        if parsed is not None:
            dt = parsed
    except Exception:
        pass
    # 2. ISO 8601 (Atom published/updated, dc:date)
    if dt is None:
        iso = s.replace("Z", "+00:00")
        try:
            dt = datetime.fromisoformat(iso)
        except Exception:
            pass
    # 3. 常见日期格式兜底
    if dt is None:
        for fmt in (
            "%Y-%m-%d %H:%M:%S",
            "%Y-%m-%d %H:%M",
            "%Y/%m/%d %H:%M:%S",
            "%Y/%m/%d",
            "%Y-%m-%d",
        ):
            try:
                dt = datetime.strptime(s[:19], fmt)
                break
            except Exception:
                continue
    if dt is None:
        return None
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    # 防止异常未来日期（允许 +1 天时区偏差）
    now_utc = datetime.utcnow()
    if dt > now_utc + timedelta(days=1):
        return now_utc
    return dt


def _local_tag(tag: str) -> str:
    if "}" in tag:
        return tag.rsplit("}", 1)[-1].lower()
    if ":" in tag:
        return tag.rsplit(":", 1)[-1].lower()
    return tag.lower()


def _child_text(elem: ET.Element, *names: str) -> str:
    wanted = {n.lower() for n in names}
    for child in elem:
        if _local_tag(child.tag) in wanted:
            txt = "".join(child.itertext()).strip()
            if txt:
                return txt
    return ""


def _extract_atom_link(entry: ET.Element, base_url: str) -> str:
    fallback = ""
    for child in entry:
        if _local_tag(child.tag) == "link":
            href = (child.attrib.get("href") or "").strip()
            rel = (child.attrib.get("rel") or "alternate").strip().lower()
            if href:
                full = urljoin(base_url, href)
                if rel == "alternate":
                    return full
                if not fallback:
                    fallback = full
            txt = "".join(child.itertext()).strip()
            if txt and not fallback:
                fallback = urljoin(base_url, txt)
    return fallback


def parse_feed_xml(xml_text: str, base_url: str) -> List[Dict[str, Any]]:
    """解析 RSS 2.0 / Atom / RDF XML，返回标准化文章列表。"""
    if not xml_text:
        return []
    # 清理非法 XML 控制字符
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", xml_text).strip()
    if not cleaned:
        return []
    # 去掉前导 BOM 或杂质文本
    lt_pos = cleaned.find("<")
    if lt_pos > 0:
        cleaned = cleaned[lt_pos:]

    items: List[Dict[str, Any]] = []
    try:
        root = ET.fromstring(cleaned)
        root_name = _local_tag(root.tag)
        entries: List[ET.Element] = []
        if root_name == "feed":
            entries = [c for c in root if _local_tag(c.tag) == "entry"]
        else:
            for elem in root.iter():
                if _local_tag(elem.tag) == "item":
                    entries.append(elem)

        for entry in entries[:MAX_ITEMS_PER_FRIEND]:
            title = _strip_html(_child_text(entry, "title"), max_len=280)
            link_url = _extract_atom_link(entry, base_url)
            if not link_url:
                guid = _child_text(entry, "guid", "id")
                if guid.startswith(("http://", "https://")):
                    link_url = guid
            if not title or not link_url or not is_safe_public_url(link_url):
                continue

            raw_summary = _child_text(
                entry, "description", "summary", "encoded", "content"
            )
            summary = _strip_html(raw_summary, max_len=180)
            raw_date = _child_text(
                entry, "pubdate", "published", "updated", "date", "created"
            )
            pub_dt = _parse_datetime(raw_date) or datetime.utcnow()
            items.append(
                {
                    "title": title,
                    "article_url": link_url[:700],
                    "summary": summary,
                    "published_at": pub_dt,
                }
            )
    except ET.ParseError:
        # 畸形 XML 兜底正则解析
        for block in re.findall(r"<(?:item|entry)\b[^>]*>([\s\S]*?)</(?:item|entry)>", cleaned, re.I)[:MAX_ITEMS_PER_FRIEND]:
            t_match = re.search(r"<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?</title>", block, re.I)
            l_match = re.search(r'<link[^>]*href=["\']([^"\']+)["\']', block, re.I) or re.search(
                r"<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?</link>", block, re.I
            )
            d_match = re.search(
                r"<(?:pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)</(?:pubDate|published|updated|dc:date)>",
                block,
                re.I,
            )
            s_match = re.search(
                r"<(?:description|summary)[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?</(?:description|summary)>",
                block,
                re.I,
            )
            title = _strip_html(t_match.group(1), max_len=280) if t_match else ""
            raw_link = (l_match.group(1).strip() if l_match else "")
            link_url = urljoin(base_url, raw_link) if raw_link else ""
            if not title or not link_url or not is_safe_public_url(link_url):
                continue
            pub_dt = _parse_datetime(d_match.group(1)) if d_match else datetime.utcnow()
            summary = _strip_html(s_match.group(1), max_len=180) if s_match else ""
            items.append(
                {
                    "title": title,
                    "article_url": link_url[:700],
                    "summary": summary,
                    "published_at": pub_dt or datetime.utcnow(),
                }
            )
    return items


def _discover_feed_links_from_html(html_text: str, site_url: str) -> List[str]:
    """从站点首页 HTML 的 <link rel='alternate'> 提取 RSS/Atom 订阅地址。"""
    discovered: List[str] = []
    for tag in re.findall(r"<link\b[^>]+>", html_text[:60000], flags=re.I):
        if not re.search(r'rel=["\'][^"\']*alternate', tag, flags=re.I):
            continue
        if not re.search(
            r'type=["\'][^"\']*(?:rss\+xml|atom\+xml|xml)', tag, flags=re.I
        ):
            continue
        href_m = re.search(r'href=["\']([^"\']+)["\']', tag, flags=re.I)
        if not href_m:
            continue
        candidate = urljoin(site_url, html.unescape(href_m.group(1).strip()))
        if is_safe_public_url(candidate) and candidate not in discovered:
            discovered.append(candidate)
    return discovered



async def _http_get_text(url: str, client=None) -> Tuple[int, str, str]:
    """Fetch with pinned public DNS + TLS validation; never follow unchecked redirects."""
    if httpx is None or client is None:
        return (0,"","")
    from app.services.friend_health import safe_public_text
    return await safe_public_text(client,url,MAX_FEED_BYTES,FETCH_TIMEOUT_SECONDS)


def _looks_like_feed(body: str, content_type: str) -> bool:
    head = (body or "")[:1200].lower()
    if any(marker in head for marker in ("<rss", "<feed", "<rdf:rdf", "<channel")):
        return True
    if ("xml" in content_type or "rss" in content_type or "atom" in content_type) and "<item" in head:
        return True
    return False


async def _fetch_single_friend_feed(
    link_row: Dict[str, Any], semaphore: asyncio.Semaphore, client=None
) -> Dict[str, Any]:
    async with semaphore:
        site_url = link_row["url"]
        explicit_rss = (link_row.get("rss_url") or "").strip()
        cached_rss = (link_row.get("rss_feed_url") or "").strip()
        candidates: List[str] = []

        if explicit_rss and is_safe_public_url(explicit_rss):
            candidates.append(explicit_rss)
        if cached_rss and is_safe_public_url(cached_rss) and cached_rss not in candidates:
            candidates.append(cached_rss)

        # 若无显式 RSS，则先读首页探测 <link rel="alternate">，再尝试常见 Feed 路径
        if not explicit_rss and is_safe_public_url(site_url):
            status, ct, html_body = await _http_get_text(site_url, client)
            if status == 200 and html_body:
                if _looks_like_feed(html_body, ct):
                    candidates.insert(0, site_url)
                else:
                    for discovered in _discover_feed_links_from_html(html_body, site_url):
                        if discovered not in candidates:
                            candidates.append(discovered)
            base_with_slash = site_url if site_url.endswith("/") else site_url + "/"
            for path in DEFAULT_FEED_PATHS:
                c = urljoin(base_with_slash, path)
                if c not in candidates:
                    candidates.append(c)

        last_err = ""
        for feed_url in candidates[:7]:
            status, ct, body = await _http_get_text(feed_url, client)
            if status != 200 or not body:
                last_err = f"HTTP {status or '超时'}"
                continue
            if not _looks_like_feed(body, ct):
                last_err = "返回内容非有效 RSS/Atom"
                continue
            parsed = parse_feed_xml(body, feed_url)
            if parsed:
                return {
                    "link_id": link_row["id"],
                    "status": "ok",
                    "feed_url": feed_url,
                    "error": None,
                    "articles": parsed,
                }
            last_err = "Feed 已连通但暂无文章"

        return {
            "link_id": link_row["id"],
            "status": "error" if explicit_rss else "unconfigured",
            "feed_url": explicit_rss or None,
            "error": (last_err or "未发现可用 RSS/Atom 源")[:280],
            "articles": [],
        }


def _rewrite_public_avatar(raw: Optional[str]) -> str:
    if not raw:
        return ""
    url = to_proxy_url(raw) or ""
    if "/api/v1/proxy/oss/" in url:
        key = url.split("/api/v1/proxy/oss/", 1)[1]
        if key.startswith(("site_images/", "link-images/", "anime-covers/", "diaries/")):
            return "/media/assets/" + key + "/"
        return ""
    return url if is_safe_public_url(url) or url.startswith("/") else ""


async def sync_friend_circle(db: Session) -> Dict[str, Any]:
    """抓取所有已启用友链的 RSS/Atom 文章并缓存到 MySQL，同时收录本站最新文章。"""
    now = datetime.utcnow()
    active_links: List[Link] = (
        db.query(Link)
        .filter(Link.is_active.is_(True))
        .order_by(desc(Link.sort_order), Link.id)
        .all()
    )

    link_snapshots = [
        {
            "id": row.id,
            "name": row.name,
            "url": row.url,
            "image_url": row.image_url,
            "rss_url": row.rss_url,
            "rss_feed_url": row.rss_feed_url,
            "is_recommended": bool(row.is_recommended),
        }
        for row in active_links
        if is_safe_public_url(row.url)
    ]

    semaphore = asyncio.Semaphore(6)
    results: List[Dict[str, Any]] = []
    if link_snapshots:
        if httpx is not None:
            limits = httpx.Limits(max_connections=12, max_keepalive_connections=0)
            async with httpx.AsyncClient(
                timeout=FETCH_TIMEOUT_SECONDS,
                headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8"},
                limits=limits,
                verify=True,
                trust_env=False,
                follow_redirects=False,
            ) as client:
                tasks = [
                    _fetch_single_friend_feed(snap, semaphore, client)
                    for snap in link_snapshots
                ]
                fetched = await asyncio.gather(*tasks, return_exceptions=True)
        else:
            tasks = [_fetch_single_friend_feed(snap, semaphore, None) for snap in link_snapshots]
            fetched = await asyncio.gather(*tasks, return_exceptions=True)
        for snap, result in zip(link_snapshots, fetched):
            if isinstance(result, asyncio.CancelledError):
                raise result
            if isinstance(result, BaseException):
                logger.warning("RSS fetch failed for link %s (%s); keeping cache", snap["id"], type(result).__name__)
                results.append({"link_id": snap["id"], "status": "error", "error": "RSS fetch failed", "feed_url": None, "articles": []})
            else:
                results.append(result)

    # A failed/blocked/empty/unconfigured fetch is not proof that previously
    # collected articles disappeared. Update only complete, nonempty, valid feeds.
    # Keep all replacements and removals in the same database transaction.
    result_map = {r["link_id"]: r for r in results}
    link_map = {row.id: row for row in active_links}
    successful_ids = {link_id for link_id, res in result_map.items()
                      if link_id in link_map and res.get("status") == "ok" and res.get("articles")}
    active_ids = set(link_map)
    existing = db.query(FriendCircleArticle).all()
    retained = [r for r in existing if not r.is_own_site and r.link_id in active_ids and r.link_id not in successful_ids]
    retained_own = [r for r in existing if r.is_own_site]

    # Stage local articles separately: any exception invalidates the entire
    # candidate list, not just the unfinished tail. A successful zero-row read
    # really does mean that no local public posts remain.
    own_records: List[FriendCircleArticle] = []
    own_read_ok = False
    own_seen = set()
    try:
        site_cfg = db.query(SiteConfig).first()
        own_name = (site_cfg.site_name if site_cfg and site_cfg.site_name else "Eysnter Blog")
        own_avatar = (site_cfg.profile_image if site_cfg and site_cfg.profile_image else "")
        own_posts = list(published(db, include_body=False))
        own_posts.sort(key=lambda p: str(p.get("published") or p.get("updated") or ""), reverse=True)
        for post in own_posts[:MAX_OWN_ARTICLES]:
            slug = post.get("slug") or post.get("id")
            if not slug:
                continue
            art_url = f"/posts/{slug}/"
            if art_url in own_seen:
                continue
            own_seen.add(art_url)
            pub_dt = _parse_datetime(str(post.get("published") or post.get("updated") or "")) or now
            own_records.append(FriendCircleArticle(
                link_id=None, friend_name=own_name, friend_url="/", friend_avatar=own_avatar,
                title=str(post.get("title") or "无标题")[:300], article_url=art_url,
                summary=_strip_html(str(post.get("description") or ""), max_len=180),
                published_at=pub_dt, is_own_site=True, is_recommended=False, fetched_at=now,
            ))
        own_read_ok = True
    except Exception as exc:
        own_records.clear()
        logger.warning("同步本站文章至朋友圈失败，保留原缓存: %s", exc)

    new_records: List[FriendCircleArticle] = []
    # Keep URLs already present in retained data, including failed local reads,
    # and deduplicate newly fetched records without deleting retained entries.
    seen_urls = {r.article_url for r in retained}
    seen_urls.update(r.article_url for r in (own_records if own_read_ok else retained_own))
    for link_id, res in result_map.items():
        row = link_map.get(link_id)
        if not row:
            continue
        row.rss_status = res["status"]
        row.rss_error = res["error"]
        if res["feed_url"]:
            row.rss_feed_url = res["feed_url"][:500]
        row.last_rss_sync_at = now
        if link_id not in successful_ids:
            continue
        articles_sorted = sorted(res["articles"], key=lambda x: x["published_at"], reverse=True)
        row.last_article_at = articles_sorted[0]["published_at"]
        for item in articles_sorted:
            key = item["article_url"].strip()[:700]
            if key in seen_urls:
                continue
            seen_urls.add(key)
            new_records.append(FriendCircleArticle(
                link_id=row.id, friend_name=row.name, friend_url=row.url, friend_avatar=row.image_url,
                title=item["title"][:300], article_url=key, summary=item["summary"],
                published_at=item["published_at"], is_own_site=False,
                is_recommended=bool(row.is_recommended), fetched_at=now,
            ))
    for row in retained:
        # Metadata may change independently of the RSS feed.
        link = link_map[row.link_id]
        row.friend_name, row.friend_avatar = link.name, link.image_url
        row.is_recommended = bool(link.is_recommended)

    # Only delete inactive/deleted sources or successfully rebuilt source rows.
    # No global table delete: a transient upstream failure cannot erase history.
    for record in existing:
        if record.is_own_site:
            if own_read_ok:
                db.delete(record)
        elif record.link_id not in active_ids or record.link_id in successful_ids:
            db.delete(record)
    if own_read_ok:
        new_records.extend(own_records)
    if new_records:
        db.add_all(new_records)
    db.commit()

    return {
        "total_friends": len(active_links),
        "subscribed_friends": len({r.link_id for r in retained + new_records if not r.is_own_site}),
        "failed_friends": len(active_ids - successful_ids),
        "own_articles": len(own_records if own_read_ok else retained_own),
        "total_articles": len(retained) + (0 if own_read_ok else len(retained_own)) + len(new_records),
        "synced_at": now.isoformat(),
    }


def get_friend_circle_data(
    db: Session,
    *,
    link_id: Optional[int] = None,
    q: Optional[str] = None,
    include_own: bool = True,
) -> Dict[str, Any]:
    """从 MySQL 缓存快速读取朋友圈聚合数据（供前台 /public/circle 和后台使用）。"""
    active_links: List[Link] = (
        db.query(Link)
        .filter(Link.is_active.is_(True))
        .order_by(desc(Link.sort_order), Link.id)
        .all()
    )

    query = db.query(FriendCircleArticle).filter(
        (FriendCircleArticle.is_own_site.is_(True)) | (FriendCircleArticle.link_id.in_([row.id for row in active_links]))
    )
    if not include_own:
        query = query.filter(FriendCircleArticle.is_own_site.is_(False))
    if link_id is not None:
        if link_id == 0:
            query = query.filter(FriendCircleArticle.is_own_site.is_(True))
        else:
            query = query.filter(FriendCircleArticle.link_id == link_id)

    all_articles: List[FriendCircleArticle] = (
        query.order_by(desc(FriendCircleArticle.published_at), desc(FriendCircleArticle.id)).all()
    )

    # 如果缓存为空，至少实时兜底返回本站公开文章，确保首次访问不会一片空白
    if not all_articles and link_id is None and include_own:
        site_cfg = db.query(SiteConfig).first()
        own_name = (site_cfg.site_name if site_cfg and site_cfg.site_name else "Eysnter Blog")
        own_avatar = _rewrite_public_avatar(
            site_cfg.profile_image if site_cfg and site_cfg.profile_image else ""
        )
        fallback_items = []
        try:
            own_posts = list(published(db, include_body=False))
            own_posts.sort(
                key=lambda p: str(p.get("published") or p.get("updated") or ""),
                reverse=True,
            )
            for idx, post in enumerate(own_posts[:MAX_OWN_ARTICLES], start=1):
                slug = post.get("slug") or post.get("id")
                pub_str = str(post.get("published") or post.get("updated") or "")[:19]
                fallback_items.append(
                    {
                        "id": -idx,
                        "link_id": None,
                        "friend_name": own_name,
                        "friend_url": "/",
                        "friend_avatar": own_avatar,
                        "title": str(post.get("title") or "无标题"),
                        "article_url": f"/posts/{slug}/",
                        "summary": _strip_html(str(post.get("description") or ""), max_len=180),
                        "published_at": pub_str,
                        "is_own_site": True,
                        "is_recommended": False,
                    }
                )
        except Exception:
            fallback_items = []

        unsubscribed = [
            {
                "id": r.id,
                "name": r.name,
                "url": r.url,
                "avatar": _rewrite_public_avatar(r.image_url),
                "rss_url": r.rss_url or "",
                "rss_status": r.rss_status or "unconfigured",
                "rss_error": r.rss_error or "",
            }
            for r in active_links
        ]
        return {
            "stats": {
                "total_friends": len(active_links),
                "subscribed_friends": 0,
                "total_articles": len(fallback_items),
                "recent_week_articles": len(fallback_items),
                "last_sync_at": None,
            },
            "sources": [],
            "unsubscribed": unsubscribed,
            "articles": fallback_items,
        }

    # 按来源聚合统计（使用全量缓存而非筛选后结果，便于侧栏展示完整好友列表）
    full_articles: List[FriendCircleArticle] = (
        db.query(FriendCircleArticle)
        .filter((FriendCircleArticle.is_own_site.is_(True)) | (FriendCircleArticle.link_id.in_([row.id for row in active_links])))
        .order_by(desc(FriendCircleArticle.published_at), desc(FriendCircleArticle.id))
        .all()
    )
    counts_by_link: Dict[int, int] = {}
    latest_by_link: Dict[int, datetime] = {}
    own_count = 0
    own_latest: Optional[datetime] = None
    last_sync_at: Optional[datetime] = None
    week_ago = datetime.utcnow() - timedelta(days=7)
    recent_week = 0

    for art in full_articles:
        if art.fetched_at and (last_sync_at is None or art.fetched_at > last_sync_at):
            last_sync_at = art.fetched_at
        if art.published_at and art.published_at >= week_ago:
            recent_week += 1
        if art.is_own_site:
            own_count += 1
            if own_latest is None or art.published_at > own_latest:
                own_latest = art.published_at
        elif art.link_id is not None:
            counts_by_link[art.link_id] = counts_by_link.get(art.link_id, 0) + 1
            prev = latest_by_link.get(art.link_id)
            if prev is None or art.published_at > prev:
                latest_by_link[art.link_id] = art.published_at

    sources = []
    unsubscribed = []
    for row in active_links:
        if row.last_rss_sync_at and (last_sync_at is None or row.last_rss_sync_at > last_sync_at):
            last_sync_at = row.last_rss_sync_at
        cnt = counts_by_link.get(row.id, 0)
        entry = {
            "id": row.id,
            "name": row.name,
            "url": row.url,
            "avatar": _rewrite_public_avatar(row.image_url),
            "rss_url": row.rss_url or row.rss_feed_url or "",
            "rss_status": row.rss_status or ("ok" if cnt > 0 else "unconfigured"),
            "rss_error": row.rss_error or "",
            "article_count": cnt,
            "is_recommended": bool(row.is_recommended),
            "is_mutual": bool(row.is_mutual),
            "last_article_at": (
                latest_by_link[row.id].isoformat()
                if row.id in latest_by_link
                else (row.last_article_at.isoformat() if row.last_article_at else None)
            ),
        }
        if cnt > 0:
            sources.append(entry)
        else:
            unsubscribed.append(entry)

    sources.sort(key=lambda s: s["last_article_at"] or "", reverse=True)

    # 关键词过滤
    q_norm = (q or "").strip().casefold()
    article_dicts = []
    for art in all_articles:
        if q_norm:
            hay = f"{art.title} {art.summary or ''} {art.friend_name}".casefold()
            if q_norm not in hay:
                continue
        article_dicts.append(
            {
                "id": art.id,
                "link_id": art.link_id,
                "friend_name": art.friend_name,
                "friend_url": art.friend_url,
                "friend_avatar": _rewrite_public_avatar(art.friend_avatar),
                "title": art.title,
                "article_url": art.article_url,
                "summary": art.summary or "",
                "published_at": art.published_at.isoformat() if art.published_at else "",
                "is_own_site": bool(art.is_own_site),
                "is_recommended": bool(art.is_recommended),
            }
        )

    return {
        "stats": {
            "total_friends": len(active_links),
            "subscribed_friends": len(sources),
            "total_articles": len(full_articles),
            "own_articles": own_count,
            "recent_week_articles": recent_week,
            "last_sync_at": last_sync_at.isoformat() if last_sync_at else None,
        },
        "sources": sources,
        "unsubscribed": unsubscribed,
        "articles": article_dicts,
    }


async def scheduled_friend_circle_sync() -> Dict[str, Any]:
    """供定时任务调度器调用的包装函数。"""
    from app.core.database import SessionLocal

    db = SessionLocal()
    try:
        summary = await sync_friend_circle(db)
        logger.info("朋友圈 RSS 定时同步完成: %s", summary)
        from app.services.friend_health import probe_friends_health
        try:
            await probe_friends_health(db, force_refresh=True)
        except Exception:
            db.rollback()
            logger.warning("友链健康检测暂未完成", exc_info=True)
        return summary
    finally:
        db.close()
