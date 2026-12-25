"""Isolated collection/analytics contract tests; no real records or external requests."""
import json
import unittest
from datetime import datetime,timedelta
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4
from fastapi import FastAPI,HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.api.v1.visit_analytics import router
from app.api.deps import get_current_active_superuser
from app.core.database import get_db, engine as application_engine
from app.models.md_file import MDFile
from app.models.user import User
from app.models.site_config import SiteConfig
from app.models.visit_analytics import VisitAnalyticsView as View, VisitAnalyticsSession as VSession
from app.services import visit_analytics as svc
from app.schemas.visit_analytics import VisitEvent, VisitSettings

class VisitAnalyticsTest(unittest.TestCase):
    def setUp(self):
        guard=patch.object(application_engine,"connect",side_effect=AssertionError("real DB forbidden"));guard.start();self.addCleanup(guard.stop)
        self.engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool);self.addCleanup(self.engine.dispose)
        svc.ensure_schema(self.engine)
        User.__table__.create(self.engine);MDFile.__table__.create(self.engine);SiteConfig.__table__.create(self.engine)
        with Session(self.engine) as db:
            db.add(User(id=1,username="fixture",email="fixture@example.com",hashed_password="fixture"));db.add(MDFile(id=5,title="fixture",original_filename="fixture.md",object_name="fixture.md",bucket_name="fixture",owner_id=1,is_public=True,encrypted=False,created_at=datetime(2025,1,1)));db.commit()
        self.app=FastAPI();self.app.include_router(router,prefix="/api/v1/visit-analytics")
        def isolated():
            with Session(self.engine) as db:yield db
        self.app.dependency_overrides[get_db]=isolated
        self.admin=False
        def auth():
            if not self.admin:raise HTTPException(401)
            return SimpleNamespace(id=1,is_superuser=True)
        self.app.dependency_overrides[get_current_active_superuser]=auth
        self.client=TestClient(self.app,base_url="http://127.0.0.1:18001",client=("127.0.0.1",1234));self.addCleanup(self.client.close)
        self.origin="http://127.0.0.1:13471"
        self.headers={"origin":self.origin,"user-agent":"Mozilla/5.0 Chrome/123.0","sec-fetch-site":"same-origin"}
        self.start=datetime(2026,1,1,4)
        self.when=self.start
        for target,value in [("trusted_origins",{self.origin}),("now_utc",None)]:
            p=patch.object(svc,target,return_value=value) if target=="trusted_origins" else patch.object(svc,target,side_effect=lambda:self.when)
            p.start();self.addCleanup(p.stop)
        p=patch.object(svc.settings,"ENVIRONMENT","development");p.start();self.addCleanup(p.stop)
        svc._rate.clear();svc._validity.clear()
    def path(self,suffix):return "/api/v1/visit-analytics/"+suffix
    def event(self,kind="view",id=None,path="/",**kw):
        return {"id":str(id or uuid4()),"kind":kind,"path":path,**kw}
    def post(self,event,headers=None):
        return self.client.post(self.path("collect"),json=event,headers=headers or self.headers)
    def count(self):
        with Session(self.engine) as db:return db.query(View).count()
    def enable(self):
        self.admin=True
        self.assertEqual(self.client.patch(self.path("settings"),json={"enabled":True,"publicEnabled":True,"performanceEnabled":False,"articlePublicEnabled":False,"dashboardEnabled":False}).json(),{"enabled":True,"publicEnabled":True,"performanceEnabled":False,"articlePublicEnabled":False,"dashboardEnabled":False})
    def test_public_dashboard_requires_separate_opt_in(self):
        self.enable()
        self.post(self.event())
        response=self.client.get(self.path("public/dashboard")+"?days=7")
        self.assertEqual(response.status_code,200)
        self.assertFalse(response.json()["dashboardEnabled"])
        self.assertEqual(response.json()["trend"],[])
        self.client.patch(self.path("settings"),json={"enabled":True,"publicEnabled":True,"dashboardEnabled":True})
        detail=self.client.get(self.path("public/dashboard")+"?days=7").json()
        self.assertTrue(detail["dashboardEnabled"])
        self.assertEqual(detail["pageviews"],1)
        self.assertEqual(len(detail["trend"]),7)
        self.assertEqual(detail["pages"],[])
        self.assertEqual(detail["activity"],[])
        with Session(self.engine) as db:
            for i in range(3):
                db.add(View(site_id=1,id=str(uuid4()),visitor="fixture-"+str(i),session="session-"+str(i),created_at=self.when,updated_at=self.when,last_active_at=self.when,path="/",source="direct",device="desktop",browser="chrome",seconds=0))
            db.commit()
        detail=self.client.get(self.path("public/dashboard")+"?days=7").json()
        self.assertEqual(detail["pages"],[{"name":"/","count":4}])
        self.assertEqual(detail["activity"],[{"day":3,"hour":12,"count":4}])
        self.assertEqual(self.client.get(self.path("public/dashboard")+"?days=366").status_code,422)
        for key in ("entries","exits","pathTransitions","session","visitor","provinces"):
            self.assertNotIn(key,detail)
        self.client.patch(self.path("settings"),json={"enabled":True,"publicEnabled":False})
        self.assertFalse(self.client.get(self.path("public/dashboard")).json()["dashboardEnabled"])
    def test_dashboard_column_added_without_changing_existing_flags(self):
        self.enable()
        from sqlalchemy import text
        with self.engine.begin() as conn:
            conn.execute(text("ALTER TABLE visit_analytics_settings DROP COLUMN dashboard_enabled"))
        svc.ensure_schema(self.engine)
        svc.ensure_schema(self.engine)
        flags=self.client.get(self.path("settings")).json()
        self.assertTrue(flags["enabled"])
        self.assertTrue(flags["publicEnabled"])
        self.assertFalse(flags["dashboardEnabled"])

    def test_old_request_stats_requires_admin_even_without_data(self):
        from app.api.v1.site_stats import router as ops_router
        app=FastAPI()
        app.include_router(ops_router,prefix="/ops")
        def reject():
            raise HTTPException(401)
        app.dependency_overrides[get_current_active_superuser]=reject
        app.dependency_overrides[get_db]=self.app.dependency_overrides[get_db]
        with TestClient(app) as client:
            self.assertEqual(client.get("/ops/").status_code,401)

    def test_default_off_auth_and_privacy(self):
        self.assertEqual(self.client.get(self.path("settings")).status_code,401)
        self.assertEqual(self.client.get(self.path("summary")).status_code,401)
        self.assertEqual(self.post(self.event()).status_code,204);self.assertEqual(self.count(),0)
        self.enable()
        for changes in ({"origin":"https://evil.invalid"},{"dnt":"1"},{"sec-gpc":"1"},{"user-agent":"Googlebot"},{"host":"evil.invalid"},{"cookie":"bad=1"},{"authorization":"Bearer synthetic"},{"sec-fetch-site":"none"}):
            self.post(self.event(),{**self.headers,**changes})
        for path in ("/admin/","/_appearance-preview/","/posts/article-1/?secret=x","/posts/article-1#fragment","/file.png"):
            self.post(self.event(path=path))
        self.assertEqual(self.count(),0)
        self.assertEqual(self.client.post(self.path("collect"),content=b'"'+b'x'*5000+b'"',headers={**self.headers,"content-type":"application/json"}).status_code,413)
    def test_idempotency_duration_and_session_window(self):
        self.enable()
        first=uuid4();self.post(self.event("view",id=first,referrer="https://example.org/path?q=secret"));self.post(self.event("view",id=first))
        self.assertEqual(self.count(),1)
        self.when=self.start+timedelta(seconds=90)
        self.post(self.event("engagement",id=first,seconds=10000)) # schema invalid, no mutation
        self.post(self.event("engagement",id=first,seconds=200));self.post(self.event("engagement",id=first,seconds=45))
        self.when=self.start+timedelta(minutes=29);self.post(self.event(path="/friends/"))
        self.when=self.start+timedelta(minutes=58);self.post(self.event(path="/circle/"))
        self.when=self.start+timedelta(minutes=89);self.post(self.event(path="/"))
        summary=self.client.get(self.path("summary")+"?days=7").json()
        self.assertEqual(summary["pageviews"],4);self.assertEqual(summary["visitors"],1);self.assertEqual(summary["sessions"],2)
        self.assertEqual(summary["averageDuration"],22.5);self.assertEqual(len(summary["trend"]),7)
        self.assertIn({"name":"example.org","count":1},summary["sources"])
        with Session(self.engine) as db:
            row=db.get(View,(1,str(first)));self.assertEqual(row.seconds,90);self.assertEqual(row.source,"example.org")
            self.assertNotEqual(row.visitor,"127.0.0.1");self.assertEqual(len(row.visitor),64)
            self.assertEqual(set(View.__table__.columns.keys()),{"site_id","id","visitor","session","created_at","updated_at","last_active_at","path","source","device","browser","seconds","country","province"})
        public=self.client.get(self.path("public")).json();self.assertEqual(public["pageviews"],4);self.assertNotIn("pages",public);self.assertNotIn("sources",public)
        self.assertEqual(self.client.patch(self.path("settings"),json={"enabled":False,"publicEnabled":True}).json(),{"enabled":False,"publicEnabled":False,"performanceEnabled":False,"articlePublicEnabled":False,"dashboardEnabled":False})
        self.assertEqual(self.client.get(self.path("public")).json()["pageviews"],0);self.assertEqual(self.count(),4)
    def test_daily_rotation_and_retention(self):
        self.enable();self.post(self.event());self.when=self.start+timedelta(days=1);self.post(self.event())
        self.assertEqual(self.client.get(self.path("summary")+"?days=7").json()["visitors"],2)
        with Session(self.engine) as db:
            svc.purge(db,self.start+timedelta(days=91));self.assertEqual(db.query(View).count(),1)
            svc.purge(db,self.start+timedelta(days=92));self.assertEqual(db.query(View).count(),0)
    def test_public_article_exact_validation(self):
        self.enable()
        with patch.object(svc,"published",side_effect=lambda db,i:iter([{"slug":"article-5"}] if i==5 else [])):
            self.post(self.event(path="/posts/article-4/"));self.post(self.event(path="/posts/article-5/"))
        self.assertEqual(self.count(),1)



    def test_multisite_exact_origin_scope_and_public_article_flags(self):
        self.enable()
        self.admin=True
        extra="https://second.example.test"
        with patch.object(svc,"extra_origins",return_value={extra}),patch.object(svc,"trusted_origins",return_value={self.origin,extra}):
            self.assertEqual(self.client.post(self.path("sites"),json={"name":"Bad","origin":"https://bad.example.test"}).status_code,422)
            created=self.client.post(self.path("sites"),json={"name":"Second","origin":extra})
            self.assertEqual(created.status_code,200);sid=created.json()["id"];self.assertGreater(sid,1)
            self.assertFalse(created.json()["enabled"])
            settings=self.client.patch(self.path("settings")+f"?siteId={sid}",json={"enabled":True,"publicEnabled":True,"performanceEnabled":True})
            self.assertEqual(settings.status_code,200)
            shared=uuid4()
            self.post(self.event(id=shared,path="/"))
            second_headers={**self.headers,"origin":extra}
            self.post(self.event(id=shared,path="/friends/"),second_headers)
            self.assertEqual(self.count(),2)
            with Session(self.engine) as db:
                a=db.get(View,(1,str(shared)));b=db.get(View,(sid,str(shared)))
                self.assertNotEqual(a.visitor,b.visitor);self.assertNotEqual(a.session,b.session)
                self.assertEqual(a.path,"/");self.assertEqual(b.path,"/friends/")
            self.assertEqual(self.client.get(self.path("summary")).json()["pageviews"],1)
            self.assertEqual(self.client.get(self.path("summary")+f"?siteId={sid}").json()["pageviews"],1)
            self.assertEqual(self.client.get(self.path("public"),headers={"origin":extra}).json()["pageviews"],1)
            self.assertEqual(self.client.get(self.path("public/config"),headers={"origin":extra}).json()["performanceEnabled"],True)
            self.assertEqual(self.client.get(self.path("public/config"),headers={"origin":"https://bad.example.test"}).status_code,404)
            self.assertEqual(self.client.get(self.path("online")+f"?siteId={sid}").json()["online"],1)
            self.when=self.start+timedelta(minutes=31)
            report=self.client.get(self.path("summary")+f"?siteId={sid}").json()
            self.assertEqual(report["completedSessions"],1);self.assertEqual(report["bounceRate"],100.0)
            self.client.patch(self.path(f"sites/{sid}"),json={"active":False})
            self.post(self.event(),second_headers);self.assertEqual(self.count(),2)
            self.assertEqual(self.client.get(self.path("public"),headers={"origin":extra}).status_code,404)
            self.assertEqual(self.client.get(self.path("summary")+f"?siteId={sid}").json()["pageviews"],1)
        self.assertEqual(self.client.get(self.path("public/articles")+"?ids=5").json()["articles"],[])
        self.client.patch(self.path("settings"),json={"enabled":True,"publicEnabled":True,"articlePublicEnabled":True})
        with patch.object(svc,"published",side_effect=lambda db,i=None:iter([{"slug":"article-5","title":"Fixture"}] if i==5 else [])):
            result=self.client.get(self.path("public/articles")+"?ids=5,6").json()
            self.assertEqual(result["articles"],[{"id":5,"path":"/posts/article-5/","pageviews":0,"visitors":0}])

    def test_entry_exit_transition_and_hover_heartbeat(self):
        self.enable();first=uuid4()
        self.post(self.event(id=first,path="/"))
        self.when=self.start+timedelta(seconds=30);self.post(self.event("engagement",id=first,seconds=30))
        second=uuid4();self.post(self.event(id=second,path="/friends/"))
        self.when=self.start+timedelta(seconds=100);self.post(self.event("engagement",id=second,path="/friends/",seconds=50))
        self.when=self.start+timedelta(seconds=200);self.post(self.event("engagement",id=second,path="/friends/",seconds=50))
        report=self.client.get(self.path("summary")).json()
        self.assertEqual(report["online"],1);self.assertEqual(report["entries"],[{"name":"/","count":1}])
        self.assertEqual(report["exits"],[{"name":"/friends/","count":1}])
        self.assertEqual(report["pathTransitions"],[{"from":"/","to":"/friends/","count":1}])
        self.assertEqual(report["averageDuration"],40.0)
        self.assertIsNone(report["bounceRate"])
        self.when=self.start+timedelta(minutes=35)
        report=self.client.get(self.path("summary")).json()
        self.assertEqual(report["online"],0);self.assertEqual(report["bounceRate"],0.0)
