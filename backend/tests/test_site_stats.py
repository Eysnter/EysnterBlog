"""Site runtime is independent of HTTP request logs and visitor analytics."""
from datetime import datetime
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.api.deps import get_current_active_superuser
from app.api.v1.site_stats import router
from app.core.database import get_db


def test_site_stats_exposes_only_uptime():
    app = FastAPI()
    app.include_router(router, prefix="/api/v1/site-stats")
    app.dependency_overrides[get_current_active_superuser] = lambda: object()
    app.dependency_overrides[get_db] = lambda: object()
    with patch("app.services.site_stats_service._get_live_start_time", return_value=datetime(2025,3,20)):
        with TestClient(app) as client:
            response = client.get("/api/v1/site-stats/")
            assert response.status_code == 200
            body = response.json()
            assert set(body) == {"uptime_days", "uptime_hours", "start_time"}
            assert body["uptime_days"] >= 0
            assert body["start_time"].startswith("2025-03-20")


def test_live_logs_and_first_party_visitors_are_separate():
    from datetime import timedelta
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from sqlalchemy.pool import StaticPool
    from app.models.request_log import RequestLog
    from app.models.visit_analytics import VisitAnalyticsView as View
    from app.services import site_stats_service, visit_analytics
    from app.services.performance_monitor import PerformanceMonitor

    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread":False})
    RequestLog.__table__.create(engine)
    View.__table__.create(engine)
    now = visit_analytics.now_utc()
    with Session(engine) as db:
        db.add(RequestLog(ip_address="203.0.113.1",path="/old-only",method="GET",created_at=now))
        db.add(RequestLog(ip_address="203.0.113.2",path="/old-only",method="GET",created_at=now))
        db.add(View(id="new-1",site_id=1,visitor="anon1",session="s1",created_at=now-timedelta(seconds=1),updated_at=now,path="/",source="direct",device="desktop",browser="chrome",seconds=1))
        db.add(View(id="new-2",site_id=2,visitor="anon2",session="s2",created_at=now-timedelta(seconds=1),updated_at=now,path="/",source="direct",device="desktop",browser="chrome",seconds=1))
        db.commit()
        # The ops log still returns request rows; new visitor counts use only
        # first-party site 1, never operations IP addresses or another site.
        with patch.object(site_stats_service,"get_excluded_visitor_ips",return_value=set()):
            assert len(site_stats_service.get_live_logs(db,0,20).logs)==2
            first=site_stats_service.get_live_logs(db,0,1)
            assert first.last_id==first.logs[0].id
        assert PerformanceMonitor()._get_visitor_stats(db)==(1,1)
    engine.dispose()
