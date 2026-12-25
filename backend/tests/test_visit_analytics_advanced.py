"""Synthetic SQLite regression for allowlisted event collection and aggregate-only reports."""
import unittest
from datetime import datetime,timedelta
from uuid import uuid4
from sqlalchemy import create_engine,select,func
from sqlalchemy.orm import Session
from unittest.mock import patch
from types import SimpleNamespace
from sqlalchemy.pool import StaticPool
from fastapi import FastAPI,HTTPException
from fastapi.testclient import TestClient
from app.core.database import engine as application_engine,get_db
from app.api.deps import get_current_active_superuser
from app.models.visit_analytics import VisitAnalyticsView as View
from app.models.visit_analytics_advanced import VisitAnalyticsEvent as Event,VisitAnalyticsVital as Vital
from app.schemas.visit_analytics_advanced import AdvancedVisitPacket,EventKeys,FunnelInput
from app.services import visit_analytics_advanced as svc
from pydantic import ValidationError

class AdvancedAnalyticsTest(unittest.TestCase):
    def setUp(self):
        guard=patch.object(application_engine,"connect",side_effect=AssertionError("real database forbidden"));guard.start();self.addCleanup(guard.stop)
        self.engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
        self.addCleanup(self.engine.dispose)
        View.__table__.create(self.engine)
        from app.models.visit_analytics import VisitAnalyticsSite
        VisitAnalyticsSite.__table__.create(self.engine)
        svc.ensure_advanced_schema(self.engine)
        self.db=Session(self.engine);self.addCleanup(self.db.close)
        self.now=datetime(2026,1,23,12)
        self.db.add_all([VisitAnalyticsSite(id=1,name="Fixture One",origin="https://fixture-one.example",active=True),VisitAnalyticsSite(id=2,name="Fixture Two",origin="https://fixture-two.example",active=True)]);self.db.commit()
    def view(self,site,session,path,minute):
        row=View(site_id=site,id=str(uuid4()),visitor="visitor-"+session,session=session,created_at=self.now+timedelta(minutes=minute),updated_at=self.now+timedelta(minutes=minute),path=path,source="direct",device="desktop",browser="chrome",seconds=0)
        self.db.add(row);self.db.commit();return row
    def packet(self,view,key="read_more",kind="event",value=None,event_id=None):
        raw=dict(id=event_id or uuid4(),viewId=view.id,kind=kind,key=key)
        if value is not None:raw["value"]=value
        return AdvancedVisitPacket.model_validate(raw)
    def collect(self,view,packet,minute):
        ok=svc.collect_advanced(self.db,view.site_id,view,packet,self.now+timedelta(minutes=minute));self.db.commit();return ok
    def test_events_allowlist_idempotence_and_site_scope(self):
        svc.write_event_keys(self.db,1,["read_more"]);svc.write_event_keys(self.db,2,["download"])
        a=self.view(1,"a","/",-10);b=self.view(2,"b","/",-10)
        packet=self.packet(a)
        self.assertTrue(self.collect(a,packet,-9));self.assertTrue(self.collect(a,packet,-8))
        self.assertFalse(self.collect(a,self.packet(a,"not_allowed"),-8))
        self.assertFalse(self.collect(b,self.packet(b),-8))
        self.assertTrue(self.collect(b,self.packet(b,"download"),-8))
        self.assertEqual(svc.events_report(self.db,1,7,self.now),{"events":[{"key":"read_more","count":1,"sessions":1}]})
        self.assertEqual(svc.events_report(self.db,2,7,self.now),{"events":[{"key":"download","count":1,"sessions":1}]})
        self.assertFalse(svc.collect_advanced(self.db,2,a,packet,self.now))
    def test_funnel_order_sessions_and_date_scope(self):
        svc.write_event_keys(self.db,1,["read_more"])
        a=self.view(1,"a","/",-20);self.collect(a,self.packet(a),-15);self.view(1,"a","/about/",-10)
        b=self.view(1,"b","/",-20);self.view(1,"b","/about/",-18);self.collect(b,self.packet(b),-15)
        self.view(1,"c","/",-20)
        d=self.view(2,"d","/",-20);svc.write_event_keys(self.db,2,["read_more"]);self.collect(d,self.packet(d),-15);self.view(2,"d","/about/",-10)
        steps=[{"kind":"path","key":"/"},{"kind":"event","key":"read_more"},{"kind":"path","key":"/about/"}]
        report=svc.funnel_report(self.db,1,steps,7,self.now)
        self.assertEqual([s["count"] for s in report["steps"]],[3,2,1]);self.assertEqual(report["converted"],1);self.assertAlmostEqual(report["rate"],33.33)
        data=svc.save_funnel(self.db,1,FunnelInput(name="Read",steps=steps));self.assertIsNone(svc.get_funnel(self.db,2,data["id"]))
    def test_vitals_upsert_percentiles_and_retention(self):
        for i,value in enumerate([100,200,300,400]):
            view=self.view(1,"s"+str(i),"/",-10)
            packet=self.packet(view,"LCP","vital",value)
            self.assertTrue(self.collect(view,packet,-9))
            self.assertTrue(self.collect(view,packet,-8))
        row=svc.performance_report(self.db,1,7,self.now)["metrics"][0]
        self.assertEqual(row,{"key":"LCP","count":4,"p50":200.0,"p75":300.0})
        self.assertEqual(svc.performance_report(self.db,2,7,self.now)["metrics"][0]["count"],0)
        svc.purge_advanced(self.db,self.now+timedelta(days=1));self.db.commit()
        self.assertEqual(self.db.scalar(select(func.count()).select_from(Vital)),0)
    def test_packet_shapes_reject_sensitive_and_out_of_range(self):
        base={"id":uuid4(),"viewId":uuid4(),"kind":"event","key":"read_more"}
        for patch in [{"key":"email@example.invalid"},{"path":"/"},{"value":3},{"value":None},{"key":"a"*41}]:
            with self.assertRaises(ValidationError):AdvancedVisitPacket.model_validate({**base,**patch})
        for value in [-1,11,float("nan"),"1",True]:
            with self.assertRaises(ValidationError):AdvancedVisitPacket.model_validate({**base,"kind":"vital","key":"CLS","value":value})
        with self.assertRaises(ValidationError):EventKeys(keys=["read_more","read_more"])

    def test_advanced_routes_require_admin_and_scope_site(self):
        from app.api.v1.visit_analytics_advanced import router
        app=FastAPI();app.include_router(router,prefix="/api/v1/visit-analytics")
        def isolated():
            with Session(self.engine) as db:yield db
        app.dependency_overrides[get_db]=isolated
        def deny():raise HTTPException(401)
        app.dependency_overrides[get_current_active_superuser]=deny
        client=TestClient(app);self.addCleanup(client.close)
        base="/api/v1/visit-analytics/sites/"
        self.assertEqual(client.get(base+"1/event-keys").status_code,401)
        app.dependency_overrides[get_current_active_superuser]=lambda:SimpleNamespace(is_superuser=True)
        response=client.put(base+"1/event-keys",json={"keys":["read_more"]})
        self.assertEqual(response.status_code,200);self.assertEqual(response.json(),{"keys":["read_more"]})
        self.assertEqual(response.headers["cache-control"],"no-store")
        self.assertEqual(client.get(base+"2/event-keys").json(),{"keys":[]})
        self.assertEqual(client.get(base+"999/events").status_code,404)
        self.assertEqual(client.get(base+"1/events?days=1").status_code,422)
        f=client.post(base+"1/funnels",json={"name":"Fixture","steps":[{"kind":"path","key":"/"},{"kind":"event","key":"read_more"}]})
        self.assertEqual(f.status_code,200);fid=str(f.json()["id"])
        self.assertEqual(client.get(base+"2/funnels/"+fid+"/report").status_code,404)
        self.assertEqual(client.delete(base+"2/funnels/"+fid).status_code,404)
        self.assertEqual(client.delete(base+"1/funnels/"+fid).status_code,204)
