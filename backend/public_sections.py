"""Allowlisted projections for Shirone. Never serialize ORM records directly."""
from html import escape
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.models.about_file import AboutFile
from app.api.v1.proxy import proxy_oss_object
from app.services.minio_service import to_proxy_url
from app.models.album import Album, Photo
from app.models.anime_watchlist import AnimeWatchlist
from app.models.diary import Diary, DiaryImage
from app.models.game_showcase import GameShowcase
from app.models.link import Link
from app.models.music import MusicLibrary
from app.models.project_info import ProjectInfo
from app.models.resource_link import ResourceLink
from app.models.skill import Skill
from app.models.sponsor import Sponsor
from app.models.timeline import Timeline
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


def tags(values):
    return [v for v in values if isinstance(v, str)] if isinstance(values, list) else []


def picture(value):
    url = to_proxy_url(value) or ""
    if "/api/v1/proxy/oss/" in url:
        key = url.split("/api/v1/proxy/oss/", 1)[1]
        if key.startswith(("site_images/", "link-images/", "anime-covers/")):
            return "/media/assets/" + key + "/"
        return ""
    return link(url)


@router.get("/assets/{key:path}")
async def assets(key: str, db: Session = Depends(get_db)):
    if not key.startswith(("site_images/", "link-images/", "anime-covers/")) or ".." in key:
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
        return [dict(id=str(d.id), published=d.created_at, encrypted=False, payload=None,
                     pinned=False, passwordHint="", location="", mood="", tags=tags(d.tags),
                     filterTags=tags(d.tags), images=[dict(src=f"/media/diary/{i.id}/", alt=d.title or "")
                         for i in d.images],
                     html=f"<strong>{escape(d.title or '')}</strong><br>" +
                          escape(d.content or "").replace("\n", "<br>"))
                for d in db.query(Diary).options(selectinload(Diary.images))
                .filter(Diary.is_public.is_(True)).order_by(Diary.created_at.desc())]
    if page == "friends":
        return [dict(id=r.id, title=r.name, desc=r.description or "", siteurl=link(r.url),
                     imgurl=picture(r.image_url), tags=tags(r.tags)) for r in active(Link) if link(r.url)]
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
                     technologies=list(r.language_stats) if isinstance(r.language_stats, dict) else [], cover=link(r.avatar_url))
                for r in db.query(ProjectInfo).filter(ProjectInfo.is_private == 0).order_by(ProjectInfo.id.desc())]
    if page == "skills":
        levels = {"INTERMEDIATE": "intermediate", "SENIOR": "advanced"}
        return [dict(name=r.name, category=r.category.value, description=r.description or "",
                     level=levels.get(getattr(r.current_level, "name", ""), "beginner"))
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
        return [dict(title=r.title, description=r.description or "", url=link(r.netease_url),
                     tracks=[dict(title=t.title, artist=t.artist, url=link(t.netease_url),
                                  id=str(t.netease_id)) for t in r.tracks if t.is_active])
                for r in active(MusicLibrary).options(selectinload(MusicLibrary.tracks))
                .filter(MusicLibrary.is_public.is_(True))]
    if page == "sponsors":
        return [dict(name="匿名" if r.is_anonymous else r.name, message=r.message or "")
                for r in active(Sponsor)]
    raise HTTPException(404)
