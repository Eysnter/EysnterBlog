"""Old request-based visitor analytics are retired (no IP aggregation survives)."""
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.api.deps import get_current_active_superuser
from app.api.v1.site_stats import router


def test_retired_visitor_routes_require_auth_and_return_gone():
    app = FastAPI()
    app.include_router(router, prefix="/api/v1/site-stats")
    app.dependency_overrides[get_current_active_superuser] = lambda: object()
    with TestClient(app) as client:
        for path in ("visitors", "detailed"):
            response = client.get("/api/v1/site-stats/" + path)
            assert response.status_code == 410
            assert response.json() == {"detail": "Use /api/v1/visit-analytics/summary"}
        paths = client.get("/openapi.json").json()["paths"]
        assert "/api/v1/site-stats/visitors" not in paths
        assert "/api/v1/site-stats/detailed" not in paths
        assert "/api/v1/site-stats/live-logs" in paths
