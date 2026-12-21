"""Offline regression tests. All writes use isolated in-memory databases."""
import asyncio
import io
from unittest import TestCase

from fastapi import HTTPException, UploadFile
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.v1.diaries import upload_moment_markdown
from app.models.album import Album, Photo
from app.models.diary import Diary, DiaryImage
from app.models.md_file import MDFile
from app.models.project_info import ProjectInfo
from app.models.request_log import RequestLog
from app.models.site_config import SiteConfig
from app.models.skill import Skill, SkillCategory
from app.models.user import User
from public_sections import section


class FusionTests(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        for model in (User, SiteConfig, Skill, ProjectInfo, Album, Photo, Diary, DiaryImage, RequestLog, MDFile):
            model.__table__.create(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)

    def upload(self, metadata, public=None):
        data = f"---\n{metadata}\n---\nprivate text".encode()
        return asyncio.run(upload_moment_markdown(
            UploadFile(io.BytesIO(data), filename="test.md"), public, self.db, User(id=1)
        ))

    def test_password_never_imported(self):
        for public in (None, True):
            with self.assertRaises(HTTPException):
                self.upload("password: secret", public)
        self.assertEqual(self.db.query(Diary).count(), 0)

    def test_private_flags(self):
        for meta in ('is_public: "false"', 'private: true', 'draft: true', 'hidden: true'):
            self.assertFalse(self.upload(meta).is_public)

    def test_skills_match_exact_language(self):
        for name in ("Java", "JavaScript", "C"):
            self.db.add(Skill(name=name, category=SkillCategory.BACKEND))
        for i, lang in enumerate(("JavaScript", "CSS", "Java")):
            self.db.add(ProjectInfo(name=lang, platform="github", url=f"https://example.org/{i}",
                                    language_stats={lang: 1}, is_private=int(i == 2)))
        self.db.flush()
        skills = section("skills", self.db)
        self.assertEqual([len(s["project_ids"]) for s in skills], [0, 1, 0])

    def test_public_stats(self):
        self.db.add_all([Diary(title="secret", content="private", is_public=False),
                         Album(title="secret", is_public=False),
                         RequestLog(path="/api/v1/diaries/42", ip_address="127.0.0.1", method="GET"),
                         RequestLog(path="/skills/", ip_address="127.0.0.1", method="GET")])
        self.db.flush()
        data = section("dashboard", self.db)
        self.assertEqual((data["album_count"], data["diary_count"], data["photo_count"]), (0, 0, 0))
        self.assertEqual(data["top_pages"], [{"path": "/skills/", "count": 1}])
