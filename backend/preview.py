"""Local article-only API. Run from the phase-one launcher."""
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

if (engine.url.host, engine.url.port, engine.url.database, settings.MINIO_ENDPOINT,
        settings.MINIO_BUCKET_NAME) != ('127.0.0.1', 15316, 'phase3', '127.0.0.1:19001', 'phase3-files'):
    raise RuntimeError('Requires isolated preview services')

from app.services.friend_circle import ensure_friend_schema

Base.metadata.create_all(engine)
ensure_friend_schema(engine)
with Session(engine) as db:
    if not db.query(SiteConfig).first():
        db.add(SiteConfig(site_name='Eysnter Blog'))
        db.commit()
    if not db.query(User).first():
        db.add(User(username='preview', email='preview@example.org', is_superuser=True,
                    hashed_password=get_password_hash(Path('../.local/admin.txt').read_text().strip())))
        db.commit()

import os
os.environ['BLOG_LINK_MAP'] = '../.local/phase3/comparison.json'
from blog_api import app
