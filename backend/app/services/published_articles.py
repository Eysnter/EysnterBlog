import hashlib
import json
from datetime import date

import frontmatter
from fastapi import HTTPException

from app.models.md_file import MDFile
from app.services.md_file import MDFileService
from app.services.article_reading import count_body_characters


def published(db, article_id=None, include_body=False):
    query = db.query(MDFile).filter(MDFile.is_public.is_(True), MDFile.encrypted.is_not(True))
    if article_id is not None:
        query = query.filter(MDFile.id == article_id)
    storage = MDFileService().minio_service
    for row in query.order_by(MDFile.pinned.desc(), MDFile.sort_order.desc(), MDFile.published.desc(), MDFile.id.desc()):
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
        raw_cover = str(meta.get('cover') or meta.get('image') or '').strip()
        raw_show_cover = meta.get('showCover', meta.get('show_cover', True))
        if isinstance(raw_show_cover, str):
            show_cover = raw_show_cover.strip().lower() not in ('false', '0', 'no', 'off')
        else:
            show_cover = bool(raw_show_cover)
        valid_raw_cover = raw_cover if raw_cover.startswith(('https://', 'http://', '/')) else ''
        cover_url = valid_raw_cover if show_cover else ''
        item = dict(id=row.id, slug=f'article-{row.id}', title=row.title,
                    description=row.description or '', published=day.isoformat(),
                    tags=[t.strip() for t in (row.tags or '').split(',') if t.strip()],
                    category=row.category or '', pinned=bool(row.pinned),
                    image=cover_url, raw_image=valid_raw_cover, show_cover=show_cover,
                    words=count_body_characters(post.content))
        item['revision'] = hashlib.sha256((json.dumps(item) + raw).encode()).hexdigest()
        item['updated'] = row.updated_at.isoformat() + 'Z'
        if article_id is not None or include_body:
            item['body'] = post.content
        yield item
