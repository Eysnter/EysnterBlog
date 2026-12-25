"""Fresh personal site defaults, tested against isolated SQLite only."""
import unittest
import xml.etree.ElementTree as ET
from unittest.mock import patch
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from starlette.requests import Request
from app.core.database import engine as application_engine
from app.api.v1.site_config import read_public_site_config
from app.models.site_config import SiteConfig
from app.schemas.site_config import SiteConfigCreate, SiteConfigUpdate
from app.services.site_config import SiteConfigService
from app.services.rss import RSSService

class FreshSiteDefaultsTest(unittest.TestCase):
    def setUp(self):
        self.guard = patch.object(application_engine, "connect", side_effect=AssertionError("real database forbidden"))
        self.guard.start()
        self.addCleanup(self.guard.stop)
        self.engine = create_engine("sqlite://")
        self.addCleanup(self.engine.dispose)
        SiteConfig.__table__.create(self.engine)
        self.db = Session(self.engine)
        self.addCleanup(self.db.close)
        self.request = Request({"type":"http","scheme":"http","server":("fixture.invalid",80),"path":"/public","headers":[]})
        self.service = SiteConfigService()

    def check_public(self, name, avatar):
        public = read_public_site_config(self.request, self.db)
        self.assertEqual(public.site_name, name)
        self.assertEqual(public.profile_image, avatar)

    def test_no_record_and_orm_creation(self):
        self.check_public("Eysnter Blog", "/images/default-profile.png")
        self.assertIsNone(self.service.get_active_site_config(self.db))
        self.db.add(SiteConfig())
        self.db.commit()
        self.check_public("Eysnter Blog", "/images/default-profile.png")

    def test_create_and_update_explicit_values(self):
        config = self.service.create_site_config(self.db, SiteConfigCreate())
        self.check_public("Eysnter Blog", "/images/default-profile.png")
        self.service.update_site_config(self.db, config, SiteConfigUpdate(site_name="Existing custom", profile_image=None))
        self.check_public("Existing custom", None)
        self.service.create_site_config(self.db, SiteConfigCreate(site_name="Explicit null", profile_image=None))
        self.check_public("Explicit null", None)
        self.service.create_site_config(self.db, SiteConfigCreate(site_name="Custom image", profile_image="https://fixture.invalid/images/other.png"))
        self.check_public("Custom image", "https://fixture.invalid/images/other.png")

    def test_rss_fresh_and_existing_name(self):
        rss = RSSService()
        with patch.object(rss.md_file_service, "get_files", return_value=([], 0)):
            def title():
                xml = rss.generate_rss_feed(self.db, "https://fixture.invalid/api/v1/rss", force_refresh=True)
                return ET.fromstring(xml).findtext("./channel/title")
            self.assertEqual(title(), "Eysnter Blog")
            self.db.add(SiteConfig(site_name="Existing title", profile_image=None))
            self.db.commit()
            self.assertEqual(title(), "Existing title")

