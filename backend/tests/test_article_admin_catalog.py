"""Admin filters and global metadata use actual isolated FastAPI/SQLite routes."""
from datetime import date, datetime
import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.api.v1.md_files import router
from app.api.deps import get_current_active_user
from app.core.database import engine as application_engine,get_db
from app.models.md_file import MDFile
from app.models.user import User

class ArticleAdminCatalogTest(unittest.TestCase):
    def setUp(self):
        guard=patch.object(application_engine,"connect",side_effect=AssertionError("real database forbidden"));guard.start();self.addCleanup(guard.stop)
        self.engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
        self.addCleanup(self.engine.dispose);User.__table__.create(self.engine);MDFile.__table__.create(self.engine)
        with Session(self.engine) as db:
            db.add(User(id=1,username="fixture",email="fixture@example.com",hashed_password="fixture",is_superuser=True,is_active=True))
            for i,category,sub,tags,public,published,pinned,weight in [
                (1,"技术","后端","Java, Spring Boot, java",True,"2025-01-01",True,0),
                (2,"技术","前端"," JavaScript, vue ",False,None,False,0),
                (3," 技术 "," 后端 ","java , C++",False,"2024-01-01",False,10),
                (4,"随笔",None,"spring boot， JavaScript",True,None,False,0)]:
                db.add(MDFile(id=i,title=f"fixture {i} 100%",original_filename=f"fixture-{i}.md",object_name=f"fixture-{i}.md",bucket_name="fixture",owner_id=1,category=category,subcategory=sub,tags=tags,is_public=public,published=date.fromisoformat(published) if published else None,pinned=pinned,sort_order=weight,created_at=datetime(2026,1,i),updated_at=datetime(2026,2,5-i)))
            db.commit()
        self.app=FastAPI();self.app.include_router(router,prefix="/md-files")
        def isolated():
            with Session(self.engine) as db:yield db
        self.app.dependency_overrides[get_db]=isolated
        self.app.dependency_overrides[get_current_active_user]=lambda:User(id=1,username="fixture",is_superuser=True,is_active=True)
        self.client=TestClient(self.app);self.addCleanup(self.client.close)
    def get(self,params=None,path="/md-files/"):
        r=self.client.get(path,params=params);self.assertEqual(r.status_code,200,r.text);return r.json()
    def test_exact_filters_and_global_metrics(self):
        result=self.get({"tag":"JAVA","category":"技术","subcategory":"后端","limit":1})
        self.assertEqual(result["total"],2);self.assertEqual(len(result["files"]),1)
        self.assertEqual(result["stats"],{"total":4,"public":2,"private":2,"draft":1,"pinned":1})
        self.assertEqual(result["options"]["categories"],[{"name":"技术","subcategories":["前端","后端"]},{"name":"随笔","subcategories":[]}])
        self.assertEqual(result["options"]["tags"],["C++","Java","JavaScript","Spring Boot","vue"])
        self.assertEqual(result["options"]["years"],[2026,2025,2024])
        self.assertEqual(self.get({"status":"draft"})["total"],1)
        self.assertEqual(self.get({"status":"private","pinned":"false"})["total"],2)
        self.assertEqual(self.get({"tag":"java","search":"%","status":"public"})["total"],1)
        self.assertEqual(self.get({"tag":"jav"})["total"],0)
        self.assertEqual(self.get({"year":2026,"date_from":"2026-01-03"})["total"],1)
        self.assertEqual(self.client.get("/md-files/",params={"date_from":"2026-02-01","date_to":"2026-01-01"}).status_code,422)
        self.assertEqual(self.get({"category":"技"})["total"],0)
        self.assertEqual(self.get({"search":"_"})["total"],0)
        self.assertEqual(self.get({"search":"%"})["total"],4)
    def test_sort_and_permission(self):
        self.assertEqual([f["id"] for f in self.get()["files"]],[1,3,4,2])
        self.assertEqual([f["id"] for f in self.get({"sort":"created-desc"})["files"]],[4,3,2,1])
        self.assertEqual([f["id"] for f in self.get({"sort":"updated-asc"})["files"]],[4,3,2,1])
        public=self.get(path="/md-files/public");self.assertNotIn("stats",public);self.assertEqual(public["total"],2)
        self.app.dependency_overrides[get_current_active_user]=lambda:User(id=2,username="reader",is_superuser=False,is_active=True)
        public=self.get({"status":"private"});self.assertNotIn("stats",public);self.assertEqual(public["total"],2);self.assertTrue(all(f["is_public"] for f in public["files"]))

