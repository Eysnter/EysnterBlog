"""Shared API for the isolated preview and the production blog."""
from app.models.site_config import SiteConfig
import hashlib
import json
from datetime import date
from pathlib import Path

import frontmatter
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import engine, get_db
from app.models import Base
from app.models.user import User
from app.models.md_file import MDFile
from app.core.security import get_password_hash
from app.api.v1 import md_files, auth, users, site_config, md_file_archive
from app.services.md_file import MDFileService
from app.core.config import settings

import os
from app.core.unified_logging import init_logging
from app.core.exceptions import CustomException
from app.core.global_exceptions import custom_exception_handler
from public_sections import assets, router as public_sections
from app.middleware.request_stats import RequestStatsMiddleware
from app.middleware.request_context import RequestContextMiddleware
from app.middleware.logging import LoggingMiddleware
from app.api.v1 import (admin, ai, albums, anime_watchlist, diaries, game_showcase,
    links, md_cache_simple, music_libraries, music_tracks, projects, proxy,
    resource_links, scheduler_api, simple_about, site_stats, skills, sponsors,
    system_logs, timelines)

init_logging(log_level=settings.LOG_LEVEL, log_file=settings.LOG_FILE,
             service_name=settings.PROJECT_NAME, environment=settings.ENVIRONMENT)
from contextlib import asynccontextmanager
from app.core.scheduler import scheduler
from app.tasks.scheduled_tasks import register_all_tasks


@asynccontextmanager
async def lifespan(app):
    register_all_tasks(scheduler)
    await scheduler.start()
    try:
        yield
    finally:
        await scheduler.stop()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_exception_handler(CustomException, custom_exception_handler)
app.include_router(public_sections)
app.include_router(site_config.router, prefix='/api/v1/site-config')
app.include_router(auth.router, prefix='/api/v1/auth')
app.include_router(users.router, prefix='/api/v1/users')

@app.middleware('http')
async def private_cache(request, call_next):
    response = await call_next(request)
    response.headers['Cache-Control'] = 'private, no-store'
    return response

# Only authenticated administrators can use the original editor endpoints.
from app.api.deps import get_current_active_superuser
app.include_router(md_file_archive.router, prefix="/api/v1/md-file-archive", dependencies=[Depends(get_current_active_superuser)])
app.include_router(md_files.router, prefix='/api/v1/md-files',
                   dependencies=[Depends(get_current_active_superuser)])

app.add_middleware(LoggingMiddleware)
app.add_middleware(RequestContextMiddleware)
app.add_middleware(RequestStatsMiddleware)

# Login, sidebar and favicon use ordinary image requests without a bearer token.
@app.get("/api/v1/proxy/oss/site_images/{key:path}")
async def branding_asset(key: str, db: Session = Depends(get_db)):
    return await assets("site_images/" + key, db)


for path, module in {
    "admin": admin, "ai": ai, "albums": albums, "anime-watchlist": anime_watchlist,
    "diaries": diaries, "game-showcase": game_showcase, "links": links,
    "md-cache-simple": md_cache_simple, "music-libraries": music_libraries,
    "music-tracks": music_tracks, "projects": projects, "proxy": proxy,
    "resource-links": resource_links, "scheduler": scheduler_api, "about": simple_about,
    "site-stats": site_stats, "skills": skills, "sponsors": sponsors,
    "system-logs": system_logs, "timelines": timelines,
}.items():
    app.include_router(module.router, prefix=f"/api/v1/{path}",
                       dependencies=[Depends(get_current_active_superuser)])

def published(db, article_id=None, include_body=False):
    query = db.query(MDFile).filter(MDFile.is_public.is_(True), MDFile.encrypted.is_not(True))
    if article_id is not None:
        query = query.filter(MDFile.id == article_id)
    storage = MDFileService().minio_service
    for row in query.order_by(MDFile.pinned.desc(), MDFile.published.desc(), MDFile.id.desc()):
        day = row.published or row.created_at.date()
        if day > date.today() or (row.file_size or 0) > 512 * 1024:
            continue
        try:
            raw = storage.get_file_content(row.object_name)
        except Exception:
            raise HTTPException(503, 'Storage unavailable')
        if len(raw.encode()) > 512 * 1024:
            continue
        try:
            post = frontmatter.loads(raw)
            meta = post.metadata
            if any(meta.get(k) for k in ('draft', 'password', 'hidden', 'encrypted', 'private')):
                continue
            if raw.lstrip().startswith('---') and post.content == raw.strip():
                continue
            if str(meta.get('published', day))[:10] > date.today().isoformat():
                continue
        except Exception:
            continue
        item = dict(id=row.id, slug=f'article-{row.id}', title=row.title,
                    description=row.description or '', published=day.isoformat(),
                    tags=[t.strip() for t in (row.tags or '').split(',') if t.strip()],
                    category=row.category or '', pinned=bool(row.pinned),
                    image=str(meta.get('cover') or meta.get('image') or ''),
                    words=row.word_count or 0)
        item['revision'] = hashlib.sha256((json.dumps(item) + raw).encode()).hexdigest()
        item['updated'] = row.updated_at.isoformat() + 'Z'
        if article_id is not None or include_body:
            item['body'] = post.content
        yield item

@app.get('/articles')
def articles(db: Session = Depends(get_db), q: str = '', feed: bool = False):
    if len(q) > 100:
        raise HTTPException(400)
    results = []
    for item in published(db, include_body=bool(q or feed)):
        body = item.pop('body', '')
        if q:
            text = ' '.join([item['title'], item['category'], *item['tags'], item['description'], body])
            pos = text.casefold().find(q.casefold())
            if pos < 0:
                continue
            item['description'] = text[max(0, pos-35):pos+100]
        if feed:
            item['description'] = item['description'] or body[:240]
        results.append(item)
        if q and len(results) == 20:
            break
    if feed:
        results.sort(key=lambda p: p['updated'], reverse=True)
        return results[:30]
    return results

@app.get('/articles/{article_id}')
def article(article_id: int, db: Session = Depends(get_db)):
    result = next(published(db, article_id), None)
    if not result:
        raise HTTPException(404)
    return result


# Keep old numeric and filename links tied to the verified migration inventory.
legacy = {}
for entry in json.loads(Path(os.environ['BLOG_LINK_MAP']).read_text(encoding='utf8')):
    if entry['state'] not in ('exact', 'conflict'):
        continue
    number = entry['old'].split('/')[-1]
    for alias in (number, Path(entry['name']).stem):
        if alias in legacy:
            raise RuntimeError('Duplicate legacy path')
        legacy[alias] = (int(number), entry['name'])

@app.get('/legacy/{slug}')
def legacy_article(slug: str, db: Session = Depends(get_db)):
    target = legacy.get(slug)
    if target:
        article_id, filename = target
        row = db.get(MDFile, article_id)
        if row and row.original_filename == filename and next(published(db, article_id), None):
            return {'id': article_id}
    raise HTTPException(404)
