"""Admin list and reorder chronology on isolated SQLite; public/RSS ordering unchanged."""
from datetime import date, datetime
import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.api.v1.md_files import router, _ordered_group
from app.api.deps import get_current_active_user
from app.core.database import engine as application_engine, get_db
from app.models.md_file import MDFile
from app.models.user import User

class AdminArticleOrderTest(unittest.TestCase):
    def setUp(self):
        self.guard=patch.object(application_engine,"connect",side_effect=AssertionError("actual DB forbidden"))
        self.guard.start();self.addCleanup(self.guard.stop)
        self.engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
        self.addCleanup(self.engine.dispose)
        User.__table__.create(self.engine);MDFile.__table__.create(self.engine)
        with Session(self.engine) as db:
            db.add(User(id=1,username="fixture",email="fixture@example.com",hashed_password="fixture",is_superuser=True,is_active=True))
            def add(i,published,created,pinned=False,weight=0,public=True):
                db.add(MDFile(id=i,title=f"fixture {i}",original_filename=f"fixture-{i}.md",object_name=f"fixture-{i}.md",
                    bucket_name="fixture",owner_id=1,pinned=pinned,sort_order=weight,is_public=public,
                    published=date.fromisoformat(published) if published else None, created_at=datetime.fromisoformat(created)))
            add(1,"2020-01-01","2020-01-01",pinned=True)
            add(2,"2021-01-01","2021-01-01",weight=10)
            add(3,"2025-12-01","2026-01-01")
            add(4,None,"2026-03-01T18:00:00",public=False)
            add(5,"2026-03-01","2026-03-01T12:00:00")
            add(6,None,"2026-03-01T12:00:00",public=True)
            add(7,"2022-01-01","2026-04-01") # explicit old published date wins over creation timestamp
            db.commit()
        app=FastAPI();app.include_router(router,prefix="/md-files")
        def isolated():
            with Session(self.engine) as db:yield db
        app.dependency_overrides[get_db]=isolated
        app.dependency_overrides[get_current_active_user]=lambda:User(id=1,username="fixture",is_superuser=True,is_active=True)
        self.client=TestClient(app)
        self.app=app
        self.addCleanup(self.client.close)

    def ids(self,path):
        r=self.client.get(path);self.assertEqual(r.status_code,200);return [x["id"] for x in r.json()["files"]]

    def test_superuser_fallback_with_ties_and_manual_priority(self):
        self.assertEqual(self.ids("/md-files/"),[1,2,4,6,5,3,7])
        self.assertEqual(self.ids("/md-files/?skip=2&limit=2"),[4,6])
        with Session(self.engine) as db:
            self.assertEqual([r.id for r in _ordered_group(db,False)],[2,4,6,5,3,7])
            self.assertIsNone(db.get(MDFile,4).published)

    def test_public_and_nonadmin_existing_order_unchanged(self):
        self.assertEqual(self.ids("/md-files/public"),[1,2,5,3,7,6])
        self.app.dependency_overrides[get_current_active_user]=lambda:User(id=2,username="reader",is_superuser=False,is_active=True)
        self.assertEqual(self.ids("/md-files/"),[1,2,5,3,7,6])
