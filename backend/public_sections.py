"""Allowlisted projections for Shirone. Never serialize ORM records directly."""
import json
from html import escape
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.models.about_file import AboutFile
from app.api.v1.proxy import proxy_oss_object
from app.services.minio_service import to_proxy_url
from app.models.album import Album, Photo
from app.models.anime_watchlist import AnimeWatchlist
from app.models.diary import Diary, DiaryImage
from app.models.game_showcase import GameShowcase
from app.models.link import FriendApplication, Link
from app.models.music import MusicLibrary
from app.schemas.link import FriendApplicationCreate, FriendClickInput
from app.services.friend_circle import get_friend_circle_data
from app.services.link import LinkService
from app.services.public_dashboard import public_dashboard
from app.models.project_info import ProjectInfo
from app.models.resource_link import ResourceLink
from app.models.site_bill import SiteBill
from app.models.site_changelog import SiteChangelog
from app.models.site_comment import SiteComment
from app.models.skill import Skill
from app.models.sponsor import Sponsor
from app.models.timeline import Timeline
from app.api.v1.bills import summarize_bills
from app.api.v1.changelogs import serialize_changelog
from app.services.friend_health import snapshot_for, click_totals, record_click
from app.services.comment_service import (
    check_like_once,
    check_rate_limit,
    detect_mood_tag,
    hash_ip,
    parse_ua_label,
    read_comment_settings,
    resolve_avatar,
    sanitize_website,
    serialize_public_comment,
)
from app.services.minio_service import minio_service

router = APIRouter(prefix="/public")


def link(value):
    try:
        parsed = urlsplit(value or "")
        if parsed.scheme in ("http", "https") and parsed.hostname and not parsed.username:
            return value
    except ValueError:
        pass
    return ""


def project_technologies(stats):
    if isinstance(stats, str):
        try:
            stats = json.loads(stats)
        except ValueError:
            return []
    if isinstance(stats, dict):
        langs = stats.get("languages")
        if isinstance(langs, list):
            out = [item.get("language") for item in langs if isinstance(item, dict) and isinstance(item.get("language"), str)]
            if out:
                return out
        return [k for k in stats.keys() if isinstance(k, str) and k not in ("languages", "total_languages", "dominant_language")]
    if isinstance(stats, list):
        return [v for v in stats if isinstance(v, str)]
    return []


def tags(values):
    if isinstance(values, list):
        return [v for v in values if isinstance(v, str)]
    if isinstance(values, str):
        return [t.strip() for t in values.split(",") if t.strip()]
    return []


def picture(value):
    url = to_proxy_url(value) or ""
    if "/api/v1/proxy/oss/" in url:
        key = url.split("/api/v1/proxy/oss/", 1)[1]
        if key.startswith(("site_images/", "link-images/", "anime-covers/", "diaries/")):
            return "/media/assets/" + key + "/"
        return ""
    return link(url)


@router.get("/assets/{key:path}")
async def assets(key: str, db: Session = Depends(get_db)):
    if not key.startswith(("site_images/", "link-images/", "anime-covers/", "diaries/")) or ".." in key:
        raise HTTPException(404)
    if key.startswith("diaries/"):
        import mimetypes
        from sqlalchemy import String, cast, or_
        # 仅允许已被公开动态/日记引用的图片公开访问，私密日记图片继续隔离
        linked_img = db.query(DiaryImage).join(Diary).filter(
            Diary.is_public.is_(True), DiaryImage.minio_object_name == key
        ).first()
        referenced = linked_img is not None or db.query(Diary).filter(
            Diary.is_public.is_(True),
            or_(
                Diary.content.contains(key),
                cast(Diary.gallery_images, String).contains(key),
            ),
        ).first() is not None
        if not referenced:
            raise HTTPException(404)
        mime = mimetypes.guess_type(key)[0] or "application/octet-stream"
        if mime not in {"image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/bmp"}:
            raise HTTPException(404)
        try:
            obj = minio_service.client.get_object(minio_service.bucket_name, key)
            try:
                return Response(obj.read(), media_type=mime)
            finally:
                obj.close()
                obj.release_conn()
        except Exception:
            raise HTTPException(404)
    if key.startswith("site_images/appearance/fonts/"):
        import os
        ext = os.path.splitext(key)[1].lower()
        font_mimes = {".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf"}
        if ext not in font_mimes:
            raise HTTPException(404)
        try:
            obj = minio_service.client.get_object(minio_service.bucket_name, key)
            try:
                return Response(obj.read(), media_type=font_mimes[ext], headers={"Cache-Control": "public, max-age=31536000"})
            finally:
                obj.close()
                obj.release_conn()
        except Exception:
            raise HTTPException(404)
    response = await proxy_oss_object(key, db, None)
    if response.media_type not in {"image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/bmp"}:
        raise HTTPException(404)
    return response


def photo_url(row):
    if row.minio_bucket == "external":
        return link(row.minio_object_name)
    return f"/media/photo/{row.id}/"


@router.get("/media/{kind}/{key}")
def media(kind: str, key: int, db: Session = Depends(get_db)):
    if kind == "photo":
        row = db.query(Photo).join(Album, Photo.album_id == Album.id).filter(
            Album.is_public.is_(True), Photo.id == key).first()
    elif kind == "diary":
        row = db.query(DiaryImage).join(Diary).filter(
            Diary.is_public.is_(True), DiaryImage.id == key).first()
    else:
        row = None
    if not row or row.minio_bucket != minio_service.bucket_name or row.mime_type not in {
        "image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"
    }:
        raise HTTPException(404)
    obj = minio_service.client.get_object(row.minio_bucket, row.minio_object_name)
    try:
        return Response(obj.read(), media_type=row.mime_type)
    finally:
        obj.close()
        obj.release_conn()


def album_item(a, detail=False):
    photos = sorted(a.photos, key=lambda p: (p.sort_order or 0, p.id))
    cover = next((p for p in photos if p.id == a.cover_photo_id), None)
    cover = cover or next((p for p in photos if p.is_cover), None)
    if photos and not cover:
        cover = photos[0]
    item = dict(id=str(a.id), title=a.title, description=a.description or "",
                date=a.created_at.date(), location="", tags=tags(a.tags),
                layout="masonry", columns=3, hidden=False, protected=False,
                photoCount=len(photos), cover=photo_url(cover) if cover else link(a.cover_image_url))
    if detail:
        item["photos"] = [dict(id=str(p.id), src=photo_url(p), alt=p.title or a.title,
            title=p.title or "", description=p.description or "", tags=tags(p.tags))
            for p in photos]
    return item


@router.get("/albums/{key}")
def album(key: int, db: Session = Depends(get_db)):
    row = db.query(Album).filter(Album.id == key, Album.is_public.is_(True)).first()
    if not row:
        raise HTTPException(404)
    return album_item(row, True)


def skill_projects(db):
    by_language = {}
    projects = db.query(ProjectInfo).filter(ProjectInfo.is_private == 0)
    for project in projects.order_by(ProjectInfo.id.desc()):
        for language in project_technologies(project.language_stats):
            key = language.strip().casefold()
            if key:
                by_language.setdefault(key, {})[project.id] = project
    return by_language


@router.get("/skills/{skill_id}")
def skill_detail(skill_id: int, db: Session = Depends(get_db)):
    row = db.query(Skill).options(selectinload(Skill.periods)).filter(Skill.id == skill_id).first()
    if not row:
        raise HTTPException(404)
    levels = {"INTERMEDIATE": "intermediate", "SENIOR": "advanced", "JUNIOR": "junior"}
    matches = skill_projects(db).get(row.name.strip().casefold(), {})
    related_projects = [
        dict(id=proj.id, title=proj.name, summary=proj.description or "",
             platform=proj.platform or "", tag=proj.tag or "", url=link(proj.url),
             technologies=project_technologies(proj.language_stats))
        for proj in matches.values()
    ]
    periods = sorted(row.periods or [], key=lambda p: p.start_date, reverse=True)
    return dict(
        id=row.id,
        name=row.name,
        category=row.category.value,
        description=row.description or "",
        level=levels.get(getattr(row.current_level, "name", ""), "beginner"),
        learning_days=row.total_learning_days or 0,
        created_at=row.created_at.isoformat() if row.created_at else "",
        updated_at=row.updated_at.isoformat() if row.updated_at else "",
        periods=[dict(
            id=p.id,
            start_date=p.start_date.isoformat() if p.start_date else "",
            end_date=p.end_date.isoformat() if p.end_date else None,
            description=getattr(p, "notes", None) or getattr(p, "description", None) or "",
        ) for p in periods],
        related_projects=related_projects,
    )


@router.post("/friends/apply")
def apply_friend_link(
    payload: FriendApplicationCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    """公开接口：访客提交友链申请，进入后台待站长审批。"""
    service = LinkService(db)
    client_ip = (
        (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        or (request.client.host if request.client else None)
    )
    try:
        row = service.create_application(payload, ip_address=client_ip)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    pending_count = (
        db.query(FriendApplication)
        .filter(FriendApplication.status == "pending")
        .count()
    )
    return {
        "id": row.id,
        "status": row.status,
        "apply_type": row.apply_type,
        "pending_count": pending_count,
        "message": "申请已提交！站长审核通过后将自动加入友人账与朋友圈。",
    }


@router.get("/friends/apply-status")
def check_friend_apply_status(
    url: str = Query(..., min_length=3, max_length=500),
    db: Session = Depends(get_db),
):
    """公开接口：访客输入站点 URL 查询友链审核进度。"""
    service = LinkService(db)
    row = service.find_application_status(url)
    if not row:
        return {"found": False, "message": "未找到该站点的申请记录"}
    return {
        "found": True,
        "id": row.id,
        "name": row.name,
        "url": row.url,
        "apply_type": row.apply_type,
        "status": row.status,
        "review_note": row.review_note or "",
        "created_at": row.created_at.isoformat() if row.created_at else "",
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
    }


@router.get("/friends/health")
async def public_friends_health(refresh: bool = Query(default=False), db: Session = Depends(get_db)):
    # Legacy refresh parameter reads the latest server cache, never performs a network probe.
    return snapshot_for(db)


@router.post("/friends/click")
def public_friend_click(payload: FriendClickInput, request: Request, db: Session = Depends(get_db)):
    if request.headers.get("dnt") == "1" or request.headers.get("sec-gpc") == "1":
        return {"counted": False}
    if payload.link_id <= 0:
        return {"counted": False}
    peer = request.client.host if request.client else "unknown"
    return {"counted": record_click(db, payload.link_id, str(payload.event_id), owner=False, bucket=peer)}


@router.get("/comments/recent")
def public_recent_comments(limit: int = Query(default=6, ge=1, le=20), db: Session = Depends(get_db)):
    cfg = read_comment_settings(db)
    if not cfg["enable"]:
        return {"enabled": False, "items": []}
    rows = (
        db.query(SiteComment)
        .filter(SiteComment.status == "approved")
        .order_by(SiteComment.created_at.desc(), SiteComment.id.desc())
        .limit(limit)
        .all()
    )
    return {"enabled": True, "items": [serialize_public_comment(r) for r in rows]}


@router.get("/comments")
def public_list_comments(page_key: str = Query(..., min_length=1, max_length=120), db: Session = Depends(get_db)):
    cfg = read_comment_settings(db)
    if not cfg["enable"]:
        return {"enabled": False, "require_moderation": cfg["requireModeration"], "total": 0, "items": []}
    rows = (
        db.query(SiteComment)
        .filter(SiteComment.page_key == page_key.strip(), SiteComment.status == "approved")
        .order_by(SiteComment.is_pinned.desc(), SiteComment.created_at.desc(), SiteComment.id.desc())
        .limit(300)
        .all()
    )
    roots = [r for r in rows if r.parent_id is None]
    child_map: dict[int, list[SiteComment]] = {}
    for r in rows:
        if r.parent_id is not None:
            child_map.setdefault(r.parent_id, []).append(r)
    items = []
    for root in roots:
        children = sorted(child_map.get(root.id, []), key=lambda x: (x.created_at or 0, x.id))
        items.append(serialize_public_comment(root, [serialize_public_comment(c) for c in children]))
    return {
        "enabled": True,
        "require_moderation": cfg["requireModeration"],
        "welcome": cfg["guestbookWelcome"],
        "total": len(rows),
        "items": items,
    }


@router.post("/comments")
async def public_create_comment(request: Request, db: Session = Depends(get_db)):
    cfg = read_comment_settings(db)
    if not cfg["enable"]:
        raise HTTPException(status_code=403, detail="评论功能当前已关闭")
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="请求体必须是有效的 JSON")
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="请求格式无效")

    if str(body.get("hp") or "").strip():
        raise HTTPException(status_code=400, detail="检测到异常提交")

    page_key = str(body.get("page_key") or "").strip()[:120]
    page_title = str(body.get("page_title") or "").strip()[:160]
    nickname = str(body.get("nickname") or "").strip()[:60]
    email = str(body.get("email") or "").strip()[:120]
    website = sanitize_website(str(body.get("website") or ""))
    content = str(body.get("content") or "").strip()
    mood_req = str(body.get("mood_tag") or "").strip()

    if not page_key or not nickname:
        raise HTTPException(status_code=422, detail="请填写你的昵称哦～")
    if len(content) < 2 or len(content) > 1500:
        raise HTTPException(status_code=422, detail="评论内容请保持在 2 至 1500 字之间")

    ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "")
    ip_digest = hash_ip(ip)
    rate_err = check_rate_limit(ip_digest)
    if rate_err:
        raise HTTPException(status_code=429, detail=rate_err)

    low_text = f"{nickname} {content}".lower()
    for kw in cfg["blockedKeywords"]:
        if kw and kw in low_text:
            raise HTTPException(status_code=422, detail="评论区违规：包含限制词。原因：内容命中站长设置的过滤关键词，请修改后再发布。")

    parent_id = None
    reply_to_id = None
    reply_to_nickname = None
    raw_reply = body.get("reply_to_id")
    if raw_reply is not None and str(raw_reply).isdigit():
        target = db.query(SiteComment).filter(SiteComment.id == int(raw_reply), SiteComment.page_key == page_key).first()
        if target:
            parent_id = target.parent_id or target.id
            reply_to_id = target.id
            reply_to_nickname = target.nickname

    status = "pending" if cfg["requireModeration"] else "approved"
    row = SiteComment(
        page_key=page_key,
        page_title=page_title,
        parent_id=parent_id,
        reply_to_id=reply_to_id,
        reply_to_nickname=reply_to_nickname,
        nickname=nickname,
        email=email or None,
        website=website or None,
        avatar_url=resolve_avatar(email),
        content=content,
        mood_tag=detect_mood_tag(content, mood_req),
        is_owner=False,
        is_pinned=False,
        status=status,
        ip_hash=ip_digest,
        ua_label=parse_ua_label(request.headers.get("user-agent")),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "status": status,
        "message": "评论已发布，感谢你的星语留痕 ✨" if status == "approved" else "评论已收到，等待站主审核通过后展示 ⏳",
        "comment": serialize_public_comment(row),
    }


@router.post("/comments/{comment_id}/like")
def public_like_comment(comment_id: int, request: Request, db: Session = Depends(get_db)):
    row = db.query(SiteComment).filter(SiteComment.id == comment_id, SiteComment.status == "approved").first()
    if not row:
        raise HTTPException(status_code=404, detail="评论不存在")
    ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "")
    if check_like_once(comment_id, hash_ip(ip)):
        row.likes = int(row.likes or 0) + 1
        db.commit()
    return {"id": row.id, "likes": int(row.likes or 0)}


@router.get("/{page}")
def section(page: str, db: Session = Depends(get_db)):
    def active(model):
        return db.query(model).filter(model.is_active.is_(True)).order_by(model.sort_order, model.id)

    if page == "about":
        return [dict(title=r.title, body=minio_service.get_file_content(r.object_name))
                for r in db.query(AboutFile).order_by(AboutFile.id.desc())]
    if page == "albums":
        return [album_item(a) for a in db.query(Album).options(selectinload(Album.photos))
                .filter(Album.is_public.is_(True)).order_by(Album.created_at.desc())]
    if page == "moments":
        import re
        MOOD_PRESET_ICONS = {
            "开心": "material-symbols:sentiment-excited-outline-rounded",
            "快乐": "material-symbols:sentiment-excited-outline-rounded",
            "阅读": "material-symbols:auto-stories-outline-rounded",
            "编码": "material-symbols:code-blocks-outline-rounded",
            "开发": "material-symbols:code-blocks-outline-rounded",
            "桌面": "material-symbols:desktop-windows-outline-rounded",
            "音乐": "material-symbols:music-note-rounded",
            "旅行": "material-symbols:flight-takeoff-rounded",
            "灵感": "material-symbols:lightbulb-outline-rounded",
        }
        def normalize_mood(val: str) -> str:
            v = (val or "").strip()
            if not v:
                return ""
            if ":" in v:
                return v
            return MOOD_PRESET_ICONS.get(v, "material-symbols:mood-rounded")

        def rewrite_diary_assets(text_val: str) -> str:
            return re.sub(
                r"/api/v1/proxy/oss/(diaries/[A-Za-z0-9_./-]+)",
                r"/media/assets/\1/",
                text_val or "",
            )

        def normalize_gallery_src(raw_src: str) -> str:
            s = (raw_src or "").strip()
            if not s:
                return ""
            if "/api/v1/proxy/oss/diaries/" in s:
                key = s.split("/api/v1/proxy/oss/", 1)[1].strip("/")
                return f"/media/assets/{key}/"
            if s.startswith("/images/"):
                return s
            return link(s)

        out_moments = []
        for d in db.query(Diary).options(selectinload(Diary.images)).filter(
            Diary.is_public.is_(True)
        ).order_by(Diary.pinned.desc(), Diary.created_at.desc(), Diary.id.desc()):
            gallery = []
            seen_srcs = set()
            if isinstance(d.gallery_images, list):
                for item in d.gallery_images:
                    if isinstance(item, dict):
                        src = normalize_gallery_src(item.get("src", ""))
                        if src and src not in seen_srcs:
                            seen_srcs.add(src)
                            gallery.append(dict(src=src, alt=str(item.get("alt") or d.title or "")))
            for i in d.images:
                if i.minio_object_name and i.minio_object_name in (d.content or ""):
                    continue
                src = f"/media/diary/{i.id}/"
                if src not in seen_srcs:
                    seen_srcs.add(src)
                    gallery.append(dict(src=src, alt=d.title or ""))
            # 若正文里有独立 Markdown 图片行且画廊为空，自动提取至 Shirone MomentGallery 展示（符合 Shirone 网格+灯箱规范）
            md_body = rewrite_diary_assets(d.content or "")
            if not gallery:
                kept_lines = []
                for line in md_body.splitlines():
                    m_img = re.fullmatch(r"\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*", line)
                    if m_img:
                        img_alt, img_src = m_img.group(1), normalize_gallery_src(m_img.group(2))
                        if img_src and img_src not in seen_srcs:
                            seen_srcs.add(img_src)
                            gallery.append(dict(src=img_src, alt=img_alt or d.title or ""))
                            continue
                    kept_lines.append(line)
                md_body = "\n".join(kept_lines).strip()
            out_moments.append(dict(
                id=str(d.id), title=d.title or "", published=d.created_at, encrypted=False, payload=None,
                pinned=bool(d.pinned), passwordHint="", location=(d.location or "").strip(),
                mood=normalize_mood(d.mood or ""), weather=d.weather or "",
                tags=tags(d.tags), filterTags=tags(d.tags),
                markdown=md_body, images=gallery,
                html=escape(md_body).replace("\n", "<br>"),
            ))
        return out_moments
    if page == "friends":
        health = snapshot_for(db)["items"]
        counts = click_totals(db)
        return [
            dict(
                id=r.id,
                title=r.name,
                desc=r.description or "",
                siteurl=link(r.url),
                imgurl=picture(r.image_url),
                tags=tags(r.tags),
                category=(r.category or "friend").strip(),
                rss_url=link(r.rss_url or r.rss_feed_url),
                rss_status=r.rss_status or "",
                is_recommended=bool(getattr(r, "is_recommended", False)),
                recommendation_tier=r.recommendation_tier or "static",
                recommendation_reason=r.recommendation_reason or "",
                visibility_status=r.visibility_status or "normal",
                unavailable_since=r.unavailable_since.isoformat() if r.unavailable_since else None,
                health=health.get(str(r.id)),
                **counts.get(r.id, {"visitor_clicks": 0, "owner_clicks": 0}),
                is_mutual=bool(getattr(r, "is_mutual", False)),
                last_article_at=r.last_article_at.isoformat() if getattr(r, "last_article_at", None) else None,
                created_at=r.created_at.isoformat() if r.created_at else "",
            )
            for r in db.query(Link)
            .filter(Link.is_active.is_(True))
            .order_by(Link.is_recommended.desc(), Link.sort_order.desc(), Link.id.asc())
            if link(r.url)
        ]
    if page == "circle":
        return get_friend_circle_data(db, include_own=True)
    if page == "compass":
        shelves = {}
        for r in active(ResourceLink):
            if link(r.url):
                shelves.setdefault(r.category or "资源", []).append(
                    dict(label=r.title, href=link(r.url), note=r.description or ""))
        return [dict(key=f"group-{i}", name=name, entries=entries)
                for i, (name, entries) in enumerate(shelves.items())]
    if page == "projects":
        return [dict(key=str(r.id), title=r.name, summary=r.description or "",
                     category=r.platform or "项目", phase={"已完成":"shipped", "进行中":"building"}.get(r.tag, "exploring"),
                     repository=link(r.url),
                     technologies=project_technologies(r.language_stats), cover=link(r.avatar_url))
                for r in db.query(ProjectInfo).filter(ProjectInfo.is_private == 0).order_by(ProjectInfo.id.desc())]
    if page == "skills":
        levels = {"INTERMEDIATE": "intermediate", "SENIOR": "advanced", "JUNIOR": "junior"}
        matches = skill_projects(db)
        return [dict(id=r.id, name=r.name, category=r.category.value, description=r.description or "",
                     level=levels.get(getattr(r.current_level, "name", ""), "beginner"),
                     learning_days=r.total_learning_days or 0,
                     project_ids=list(matches.get(r.name.strip().casefold(), {})),
                     created_at=r.created_at.isoformat() if r.created_at else "",
                     updated_at=r.updated_at.isoformat() if r.updated_at else "")
                for r in db.query(Skill).order_by(Skill.id)]
    if page == "timeline":
        return [dict(title=r.title, date=r.start_date.isoformat()[:10], subtitle=r.subtitle or "",
                     category="时间线", description=r.description or "", location=r.location or "",
                     tags=tags(r.tags)) for r in db.query(Timeline).filter(Timeline.is_public.is_(True))
                .order_by(Timeline.start_date.desc())]
    if page == "anime":
        return [dict(title=r.title, cover=picture(r.cover_image_url), link=link(r.url),
                     status=r.status if r.status in ("watching","completed","dropped") else "planned",
                     rating=r.rating or 0, year="", genres=tags(r.tags), description=r.description or "",
                     progress=dict(watched=r.current_episode or 0, total=r.total_episodes or 0))
                for r in active(AnimeWatchlist)]
    if page == "games":
        states = {"playing":"playing", "completed":"completed", "want_play":"wishlist"}
        return [dict(id=str(r.id), name=r.title, developer=r.developer or "", category=r.category or "游戏",
                     status=states.get(r.status,"backlog"), cover=picture(r.cover_image_url), rating=r.rating or 0,
                     hours=r.play_time or 0, platform=r.platform or "", tags=tags(r.tags),
                     description=r.description or "", link=link(r.steam_url), featured=bool(r.is_favorite))
                for r in active(GameShowcase).filter(GameShowcase.is_r18.is_(False))]
    if page == "music":
        def track_src(t):
            nid = str(t.netease_id or "").strip()
            if nid.isdigit():
                return f"https://music.163.com/song/media/outer/url?id={nid}.mp3"
            return ""
        return [dict(id=str(r.id), title=r.title, description=r.description or "",
                     cover=picture(r.cover_image_url), url=link(r.netease_url),
                     track_count=len([t for t in r.tracks if t.is_active]),
                     tracks=[dict(title=t.title, artist=t.artist or "未知歌手", album=t.album or "",
                                  cover=picture(t.cover_image_url) or picture(r.cover_image_url),
                                  duration=t.duration or 0, url=link(t.netease_url),
                                  category=t.category or "pop",
                                  play_count=t.play_count or 0,
                                  is_favorite=bool(t.is_favorite),
                                  src=track_src(t), id=str(t.netease_id or t.id))
                             for t in sorted(r.tracks, key=lambda x: (x.sort_order or 0, x.id)) if t.is_active])
                for r in active(MusicLibrary).options(selectinload(MusicLibrary.tracks))
                .filter(MusicLibrary.is_public.is_(True))]
    if page == "dashboard":
        return public_dashboard(db)
    if page == "sponsors":
        return [dict(name="匿名" if r.is_anonymous else r.name, message=r.message or "")
                for r in active(Sponsor)]
    if page == "changelogs":
        rows = (
            db.query(SiteChangelog)
            .filter(SiteChangelog.is_published.is_(True))
            .order_by(
                SiteChangelog.is_pinned.desc(),
                SiteChangelog.release_date.desc(),
                SiteChangelog.sort_order.desc(),
                SiteChangelog.id.desc(),
            )
            .all()
        )
        return [serialize_changelog(r) for r in rows]
    if page == "bills":
        rows = (
            db.query(SiteBill)
            .filter(SiteBill.is_published.is_(True))
            .order_by(SiteBill.sort_order.desc(), SiteBill.paid_date.desc(), SiteBill.id.desc())
            .all()
        )
        return summarize_bills(rows)
    raise HTTPException(404)
