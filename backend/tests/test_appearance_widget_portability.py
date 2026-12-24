"""Real appearance routes/auth on an isolated in-memory database.

Run with the offline test environment (see tests/conftest.py), or directly as
unittest with explicit synthetic env. It never imports main/lifespan, uses an
independent FastAPI instance, creates only two SQLite tables and performs no
request to the running blog, storage, background services, or operator DB.
"""
from copy import deepcopy
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.v1.site_config import router
from app.core.database import engine as application_engine, get_db
from app.core.security import create_access_token, create_refresh_token
from app.models.site_config import SiteConfig
from app.models.user import User

SCOPES = ("default", "home", "post", "friends", "circle", "music", "skills", "dashboard")
PORTABLE = (
    "profile", "announcement", "music", "latest-moments", "weather", "quote",
    "categories", "series", "tags", "stats", "calendar",
    "friend-site-card", "friend-rules", "friend-stats", "friend-rss-mini",
    "friend-status", "friend-tags", "circle-stats", "circle-sources",
    "circle-rank", "circle-unsub", "music-overview", "music-player",
    "music-categories", "music-playlists", "music-recent",
    "skill-summary", "skill-levels", "skill-learning", "skill-categories",
    "skill-projects", "dash-status", "dash-content", "dash-today",
)
COLLAPSIBLE = {"categories", "series", "tags", "latest-moments"}


def all_portable_layouts():
    """Clients decide valid scope placement; this test verifies lossless JSON."""
    layouts = {}
    for index, scope in enumerate(SCOPES):
        ids = PORTABLE[index:] + PORTABLE[:index]
        items = []
        for i, widget_id in enumerate(ids):
            item = {"id": widget_id, "slot": "sticky" if i % 3 == 0 else "top"}
            if widget_id in COLLAPSIBLE:
                item["collapseAfter"] = i % 12 + 1
            items.append(item)
        if scope == "post":
            items.append({"id": "toc", "slot": "sticky"})
        layouts[scope] = {"left": items[::2], "right": items[1::2]}
    return layouts


class AppearanceWidgetPortabilityTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        self.Session = sessionmaker(bind=self.engine)
        User.__table__.create(bind=self.engine)
        SiteConfig.__table__.create(bind=self.engine)
        self.baseline = {
            "version": 4,
            "admin": {"brandName": "Fixture"},
            "theme": {"defaultMode": "light"},
            "sidebar": {"side": "left", "widgets": [{"type": "profile", "enable": True}]},
            "pageWidgets": {
                scope: {"left": [{"id": "profile", "slot": "top"}], "right": []}
                for scope in SCOPES
            },
        }
        with self.Session.begin() as db:
            db.add_all([
                User(username="fixture-admin", email="admin@example.com",
                     hashed_password="unused-fixture", is_superuser=True, is_active=True),
                User(username="fixture-reader", email="reader@example.com",
                     hashed_password="unused-fixture", is_superuser=False, is_active=True),
                SiteConfig(site_name="Synthetic fixture", is_active=True,
                           appearance_settings=deepcopy(self.baseline)),
            ])
        test_app = FastAPI()
        test_app.include_router(router, prefix="/site-config")

        def isolated_db():
            with self.Session() as db:
                yield db

        test_app.dependency_overrides[get_db] = isolated_db
        self.client = TestClient(test_app)
        self.admin = {"Authorization": f"Bearer {create_access_token('fixture-admin')}"}
        self.reader = {"Authorization": f"Bearer {create_access_token('fixture-reader')}"}
        self.refresh_token = {"Authorization": f"Bearer {create_refresh_token('fixture-admin')}"}
        # Fail loudly if production application engine is ever touched.
        self.app_connect = patch.object(
            application_engine, "connect", side_effect=AssertionError("application DB forbidden in fixture")
        )
        self.app_connect.start()

    def tearDown(self):
        self.app_connect.stop()
        self.client.close()
        self.engine.dispose()

    def saved(self):
        with self.Session() as db:
            return db.execute(select(SiteConfig)).scalar_one().appearance_settings

    def test_authorization_and_read_are_non_mutating(self):
        for method in (self.client.get, self.client.put):
            options = {} if method.__name__ == "get" else {"json": {"settings": {"version": 99}}}
            self.assertEqual(method("/site-config/appearance", **options).status_code, 401)
            self.assertEqual(method("/site-config/appearance", headers=self.reader, **options).status_code, 403)
            self.assertEqual(method("/site-config/appearance", headers=self.refresh_token, **options).status_code, 401)
        response = self.client.get("/site-config/appearance", headers=self.admin)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["settings"], self.baseline)
        public = self.client.get("/site-config/public")
        self.assertEqual(public.status_code, 200)
        self.assertEqual(public.json()["appearance_settings"], self.baseline)
        self.assertEqual(self.saved(), self.baseline)

    def test_all_portable_ids_persist_every_scope_with_order_and_options(self):
        self.assertEqual(len(set(PORTABLE)), 34)
        proposed = deepcopy(self.baseline)
        proposed["pageWidgets"] = all_portable_layouts()
        # Existing admin branding is preserved on an appearance-only save.
        proposed.pop("admin")
        expected = deepcopy(proposed)
        expected["admin"] = self.baseline["admin"]
        response = self.client.put(
            "/site-config/appearance", headers=self.admin, json={"settings": proposed}
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["settings"], expected)
        self.assertEqual(response.json()["appearance_settings"], expected)
        self.assertEqual(self.saved(), expected)
        self.assertEqual(
            self.client.get("/site-config/appearance", headers=self.admin).json()["settings"],
            expected,
        )
        self.assertEqual(
            self.client.get("/site-config/public").json()["appearance_settings"], expected
        )
        # Editing one scope subsequently must not change inherited/default
        # layouts or any other page, and explicit empty columns stay empty.
        changed = deepcopy(expected)
        changed["pageWidgets"]["home"] = {
            "left": [{"id": "friend-status", "slot": "sticky"}], "right": []
        }
        response = self.client.put(
            "/site-config/appearance", headers=self.admin,
            json={"appearance_settings": changed, "reset_visitor_cache": True},
        )
        self.assertEqual(response.status_code, 200, response.text)
        changed["version"] = 5
        self.assertEqual(self.saved(), changed)
        self.assertEqual(self.saved()["pageWidgets"]["default"], expected["pageWidgets"]["default"])
        self.assertEqual(
            self.client.get("/site-config/public").json()["appearance_settings"], changed
        )


if __name__ == "__main__":
    unittest.main()