"""Public content overview; HTTP request logs are private operations data."""
from datetime import datetime
from app.models.album import Album, Photo
from app.models.diary import Diary
from app.services.published_articles import published
from app.services.site_stats_service import _get_live_start_time

def public_dashboard(db):
    articles = list(published(db))
    albums = db.query(Album).filter(Album.is_public.is_(True))
    photos = db.query(Photo).join(Album, Photo.album_id == Album.id).filter(Album.is_public.is_(True))
    diaries = db.query(Diary).filter(Diary.is_public.is_(True))
    uptime = datetime.utcnow() - _get_live_start_time(db)

    activity_timestamps = []
    for item in articles:
        if item.get("updated"):
            activity_timestamps.append(str(item["updated"]))
        elif item.get("published"):
            activity_timestamps.append(f"{item['published']}T12:00:00Z")
    for row in diaries.with_entities(Diary.created_at, Diary.updated_at).all():
        dt = row[1] or row[0]
        if dt is not None:
            iso = dt.isoformat()
            activity_timestamps.append(iso if iso.endswith("Z") or "+" in iso else iso + "Z")
    for row in photos.with_entities(Photo.created_at).order_by(Photo.created_at.desc()).limit(120).all():
        dt = row[0]
        if dt is not None:
            iso = dt.isoformat()
            activity_timestamps.append(iso if iso.endswith("Z") or "+" in iso else iso + "Z")
    activity_timestamps.sort(reverse=True)

    # Public traffic is served by /api/v1/visit-analytics/public/dashboard.
    return dict(
        uptime_days=uptime.days,
        uptime_hours=uptime.seconds // 3600,
        album_count=albums.count(),
        photo_count=photos.count(),
        diary_count=diaries.count(),
        article_count=len(articles),
        total_words=sum(int(item.get("words") or 0) for item in articles),
        content_activity=activity_timestamps[:500],
    )
