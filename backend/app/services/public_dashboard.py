"""Public statistics use only visitor-facing paths, never arbitrary log URLs."""
from datetime import datetime

from sqlalchemy import distinct, func

from app.models.album import Album, Photo
from app.models.diary import Diary
from app.models.request_log import RequestLog
from app.services.published_articles import published
from app.services.site_stats_service import _get_live_start_time

PAGES = (
    "/", "/archive/", "/categories/", "/tags/", "/about/", "/albums/",
    "/anime/", "/compass/", "/friends/", "/games/", "/moments/", "/music/",
    "/projects/", "/skills/", "/sponsors/", "/timeline/", "/dashboard/",
)


def public_dashboard(db):
    articles = [f"/posts/{item['slug']}/" for item in published(db)]
    albums = db.query(Album).filter(Album.is_public.is_(True))
    photos = db.query(Photo).join(Album, Photo.album_id == Album.id).filter(Album.is_public.is_(True))
    logs = db.query(RequestLog).filter(
        RequestLog.method == "GET", RequestLog.path.in_([*PAGES, *articles])
    )
    now = datetime.utcnow()
    total, visitors = logs.with_entities(
        func.count(), func.count(distinct(RequestLog.ip_address))
    ).one()
    today, today_visitors = logs.filter(
        RequestLog.created_at >= now.replace(hour=0, minute=0, second=0, microsecond=0)
    ).with_entities(func.count(), func.count(distinct(RequestLog.ip_address))).one()
    hits = func.count(RequestLog.id)
    popular = logs.with_entities(RequestLog.path, hits).group_by(RequestLog.path).order_by(
        hits.desc(), RequestLog.path
    ).limit(5)
    uptime = now - _get_live_start_time(db)
    return dict(
        uptime_days=uptime.days, uptime_hours=uptime.seconds // 3600,
        total_requests=total, today_requests=today,
        total_visitors=visitors, today_visitors=today_visitors,
        average_requests_per_day=round(total / max(1, uptime.days), 2),
        album_count=albums.count(), photo_count=photos.count(),
        diary_count=db.query(Diary).filter(Diary.is_public.is_(True)).count(),
        article_count=len(articles),
        top_pages=[dict(path=path, count=count) for path, count in popular],
    )
