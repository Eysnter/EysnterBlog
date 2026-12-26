"""Credential changes and sessions on a synthetic SQLite app only."""
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # register associations
from app.api.v1 import auth, users
from app.core.database import engine as application_engine, get_db
from app.core.global_exceptions import register_exception_handlers
from app.core.security import create_access_token, create_refresh_token, get_password_hash, verify_password
from app.models.refresh_session import RefreshSession
from app.models.user import User

OLD = "fixture-current-phrase"
NEW = "fixture-new-long-phrase"
OTHER = "fixture-other-phrase"


class AccountSecurityTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        User.__table__.create(self.engine)
        RefreshSession.__table__.create(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        with self.Session.begin() as db:
            db.add_all([
                User(username="own-fixture", email="own@example.com", hashed_password=get_password_hash(OLD), is_active=True, is_superuser=True),
                User(username="other-fixture", email="other@example.com", hashed_password=get_password_hash(OTHER), is_active=True, is_superuser=False),
            ])
        app = FastAPI()
        register_exception_handlers(app)
        app.include_router(auth.router, prefix="/api/v1/auth")
        app.include_router(users.router, prefix="/api/v1/users")
        def isolated():
            with self.Session() as db:
                yield db
        app.dependency_overrides[get_db] = isolated
        self.client = TestClient(app)
        self.block = patch.object(application_engine, "connect", side_effect=AssertionError("operator DB forbidden"))
        self.block.start()
        for limiter in [auth._login_attempt_limiter, auth._login_ip_limiter, auth._refresh_limiter]:
            limiter._events.clear()
        if hasattr(auth, "_account_change_limiter"):
            auth._account_change_limiter._events.clear()

    def tearDown(self):
        self.block.stop()
        self.client.close()
        self.engine.dispose()

    def login(self, username="own-fixture", password=OLD):
        response = self.client.post("/api/v1/auth/login", data={"username": username, "password": password})
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": "Bearer " + response.json()["access_token"]}, self.client.cookies.get(auth.REFRESH_COOKIE_NAME)

    def change(self, credentials, **payload):
        return self.client.patch("/api/v1/auth/account", headers=credentials, json=payload)

    def me(self, headers):
        return self.client.get("/api/v1/users/me", headers=headers)

    def refresh(self, token):
        self.client.cookies.clear()
        return self.client.post("/api/v1/auth/refresh", json={"refresh_token": token})

    def test_rename_and_password_change_requires_current_password_revokes_all_sessions(self):
        first, refresh_first = self.login()
        second, refresh_second = self.login()
        self.assertEqual(self.me(first).status_code, 200, "another login must not invalidate existing session")
        rejected = self.change(second, current_password="incorrect", username="new-fixture", new_password=NEW)
        self.assertEqual(rejected.status_code, 403)
        self.assertEqual(self.me(second).json()["username"], "own-fixture")
        changed = self.change(second, current_password=OLD, username="new-fixture", new_password=NEW)
        self.assertEqual(changed.status_code, 200, changed.text)
        self.assertEqual(changed.json(), {"reauthenticate": True})
        self.assertNotIn(OLD, changed.text)
        self.assertNotIn(NEW, changed.text)
        self.assertIn("Max-Age=0", changed.headers["set-cookie"])
        for old in [first, second]:
            self.assertEqual(self.me(old).status_code, 401)
        for token in [refresh_first, refresh_second]:
            self.assertEqual(self.refresh(token).status_code, 401)
        self.assertEqual(self.client.post("/api/v1/auth/login", data={"username":"own-fixture","password":OLD}).status_code, 401)
        fresh, _ = self.login("new-fixture", NEW)
        account = self.me(fresh).json()
        self.assertEqual(account["username"], "new-fixture")
        self.assertNotIn("hashed_password", account)
        with self.Session() as db:
            self.assertTrue(verify_password(NEW, db.query(User).filter(User.username=="new-fixture").one().hashed_password))
            self.assertEqual(db.query(RefreshSession).filter(RefreshSession.revoked_at.is_(None)).count(),1)

    def test_invalid_input_and_duplicate_never_update(self):
        headers,_ = self.login()
        for payload,status in [
            ({"current_password":OLD,"username":"other-fixture"},409),
            ({"current_password":OLD,"username":"  invalid  "},422),
            ({"current_password":OLD,"new_password":"short"},422),
            ({"current_password":OLD,"new_password":OLD},422),
            ({"current_password":OLD},422),
            ({"current_password":OLD,"new_password":NEW,"user_id":2},422),
        ]:
            response=self.change(headers,**payload)
            self.assertEqual(response.status_code,status,response.text)
            self.assertNotIn(OLD,response.text)
        self.assertEqual(self.me(headers).json()["username"],"own-fixture")

    def test_old_generic_self_updates_cannot_bypass_verification(self):
        headers,_=self.login()
        own_id=self.me(headers).json()["id"]
        for endpoint in ["/api/v1/users/me",f"/api/v1/users/{own_id}"]:
            self.assertEqual(self.client.put(endpoint,headers=headers,json={"password":NEW}).status_code,403)
            self.assertEqual(self.client.put(endpoint,headers=headers,json={"username":"bypass"}).status_code,403)
            self.assertEqual(self.client.put(endpoint,headers=headers,json={"full_name":"Updated display"}).status_code,200)
        self.assertEqual(self.me(headers).json()["username"],"own-fixture")

    def test_regular_user_can_change_self_but_cannot_modify_others(self):
        headers,refresh=self.login("other-fixture",OTHER)
        owner_id=self.me(headers).json()["id"]
        self.assertEqual(self.client.put(f"/api/v1/users/{owner_id-1}",headers=headers,json={"password":NEW}).status_code,403)
        self.assertEqual(self.change(headers,current_password=OTHER,new_password=NEW).status_code,200)
        self.assertEqual(self.me(headers).status_code,401)
        self.assertEqual(self.refresh(refresh).status_code,401)
        fresh,_=self.login("other-fixture",NEW)
        self.assertFalse(self.me(fresh).json()["is_superuser"])

    def test_admin_other_user_reset_revokes_their_sessions_only(self):
        other,other_refresh=self.login("other-fixture",OTHER)
        own,own_refresh=self.login()
        other_id=self.me(other).json()["id"]
        response=self.client.put(f"/api/v1/users/{other_id}",headers=own,json={"password":NEW})
        self.assertEqual(response.status_code,200,response.text)
        self.assertEqual(self.me(own).status_code,200)
        self.assertEqual(self.me(other).status_code,401)
        self.assertEqual(self.refresh(other_refresh).status_code,401)
        self.assertEqual(self.refresh(own_refresh).status_code,200)

    def test_legacy_unbound_access_rejected_refresh_can_migrate(self):
        _,_=self.login()
        legacy_access={"Authorization":"Bearer "+create_access_token("own-fixture")}
        self.assertEqual(self.me(legacy_access).status_code,401)
        with self.Session.begin() as db:
            from datetime import datetime,timedelta
            legacy=create_refresh_token("own-fixture",jti="legacy-session-fixture")
            uid=db.query(User).filter(User.username=="own-fixture").one().id
            db.add(RefreshSession(jti="legacy-session-fixture",user_id=uid,expires_at=datetime.utcnow()+timedelta(days=2)))
        result=self.refresh(legacy)
        self.assertEqual(result.status_code,200,result.text)
        self.assertEqual(self.me({"Authorization":"Bearer "+result.json()["access_token"]}).status_code,200)
        self.assertEqual(self.refresh(legacy).status_code,401)

    def test_rename_only_rejects_old_identity_after_username_reuse(self):
        original, refresh = self.login()
        user_id = self.me(original).json()["id"]
        self.assertEqual(self.change(original, current_password=OLD, username="moved-fixture").status_code, 200)
        moved, _ = self.login("moved-fixture", OLD)
        self.assertEqual(self.me(moved).json()["id"], user_id)
        with self.Session.begin() as db:
            db.add(User(username="own-fixture", email="fresh@example.com",
                        hashed_password=get_password_hash(OTHER), is_active=True, is_superuser=False))
        self.assertEqual(self.me(original).status_code, 401)
        self.assertEqual(self.refresh(refresh).status_code, 401)
        fresh, _ = self.login("own-fixture", OTHER)
        self.assertNotEqual(self.me(fresh).json()["id"], user_id)
        self.assertFalse(self.me(fresh).json()["is_superuser"])

    def test_sensitive_validation_errors_do_not_echo_or_log_inputs(self):
        self.assertEqual(self.client.patch("/api/v1/auth/account", json={"current_password":OLD,"new_password":NEW}).status_code, 401)
        headers,_=self.login()
        secret="synthetic-secret-never-log"
        # Malformed JSON must not be reflected by automatic validation handlers.
        invalid=self.client.patch("/api/v1/auth/account",headers={**headers,"Content-Type":"application/json"},content='{"current_password":"'+secret+'"')
        self.assertEqual(invalid.status_code,422)
        self.assertNotIn(secret,invalid.text)
        with patch("app.core.global_exceptions.logger.warning") as log:
            malformed=self.client.put("/api/v1/users/me",headers=headers,json={"password":{"value":secret}})
            self.assertEqual(malformed.status_code,422)
            self.assertNotIn(secret,malformed.text)
            self.assertNotIn(secret,str(log.call_args_list))

    def test_logout_revokes_access_and_refresh(self):
        headers,refresh=self.login()
        self.assertEqual(self.client.post("/api/v1/auth/logout").status_code,204)
        self.assertEqual(self.me(headers).status_code,401)
        self.assertEqual(self.refresh(refresh).status_code,401)


if __name__ == "__main__":
    unittest.main()
