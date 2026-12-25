"""A private article content GET must never advance optimistic edit revision."""
from datetime import datetime
import unittest
from unittest.mock import patch
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.api.v1.md_files import router
from app.api.deps import get_current_active_user
from app.core.database import get_db, engine as application_engine
from app.core.exceptions import NotFoundException
from app.models.md_file import MDFile
from app.models.user import User
import app.services.md_file as md_service

class FakeStorage:
    def __init__(self):self.signs=0;self.reads=0
    def get_file_url(self,key,presigned=False):
        self.signs+=1
        return "/synthetic-signature/"+str(self.signs)
    def get_file_content(self,key):
        self.reads+=1
        return "# private fixture"

class ContentReadRevisionTest(unittest.TestCase):
    def setUp(self):
        guard=patch.object(application_engine,"connect",side_effect=AssertionError("real DB forbidden"));guard.start();self.addCleanup(guard.stop)
        self.engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool);self.addCleanup(self.engine.dispose)
        User.__table__.create(self.engine);MDFile.__table__.create(self.engine)
        with Session(self.engine) as db:
            db.add(User(id=1,username="fixture",email="fixture@example.com",hashed_password="fixture",is_superuser=True,is_active=True))
            for i,proxy in [(1,"/api/proxy/md/1"),(2,None)]:
                db.add(MDFile(id=i,title="synthetic",original_filename=f"fixture-{i}.md",object_name=f"fixture-{i}.md",bucket_name="fixture",
                    owner_id=1,is_public=False,encrypted=False,etag="stable",file_url="/synthetic-old-url",proxy_url=proxy,
                    updated_at=datetime(2026,1,1),created_at=datetime(2026,1,1)))
            db.commit()
        app=FastAPI();app.include_router(router,prefix="/md-files")
        def isolated():
            with Session(self.engine) as db:yield db
        self.user=User(id=1,username="fixture",is_superuser=True,is_active=True)
        app.dependency_overrides[get_db]=isolated;app.dependency_overrides[get_current_active_user]=lambda:self.user
        @app.exception_handler(NotFoundException)
        def missing(request:Request,exc:NotFoundException):
            return JSONResponse({"detail":"not found"},status_code=404)
        self.storage=FakeStorage()
        mock=patch.object(md_service,"_minio_singleton",self.storage);mock.start();self.addCleanup(mock.stop)
        self.client=TestClient(app);self.addCleanup(self.client.close)
    def test_content_read_does_not_resign_or_advance_revision(self):
        for i in (1,2):
            a=self.client.get(f"/md-files/{i}/content");b=self.client.get(f"/md-files/{i}/content")
            self.assertEqual(a.status_code,200);self.assertEqual(b.status_code,200)
            self.assertEqual(a.json()["updated_at"],"2026-01-01T00:00:00")
            self.assertEqual(a.json()["updated_at"],b.json()["updated_at"])
            self.assertEqual(a.json()["etag"],b.json()["etag"]);self.assertEqual(a.json()["content"],b.json()["content"])
        self.assertEqual(self.storage.signs,0)
        with Session(self.engine) as db:
            self.assertEqual(db.get(MDFile,1).file_url,"/synthetic-old-url")
            self.assertIsNone(db.get(MDFile,2).proxy_url)
            self.assertEqual(db.get(MDFile,2).updated_at,datetime(2026,1,1))
        self.assertEqual(self.client.get("/md-files/1").status_code,200)
        self.assertEqual(self.storage.signs,1) # metadata route still explicitly refreshes.
    def test_private_content_permission_preserved(self):
        self.user=User(id=2,username="reader",is_superuser=False,is_active=True)
        self.assertEqual(self.client.get("/md-files/1/content").status_code,404)
        self.assertEqual(self.storage.signs,0);self.assertEqual(self.storage.reads,0)
        self.user=User(id=1,username="owner",is_superuser=False,is_active=True)
        self.assertEqual(self.client.get("/md-files/1/content").status_code,200)
        self.assertEqual(self.storage.signs,0)
