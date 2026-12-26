"""Real admin JWT/policy tests on an isolated in-memory SQLite database only."""
from datetime import datetime, timedelta
from uuid import uuid4
from unittest.mock import AsyncMock, patch
import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models
from app.api.v1 import chat_admin
from app.core.database import get_db, engine as application_engine
from app.core.security import create_access_token
from app.models.user import User
from app.models.refresh_session import RefreshSession
from app.models.chat_matrix import ChatMatrixState
from app.models.chat import ChatSettings, ChatRoom, ChatIdentity, ChatAttachment, ChatMessage, ChatReport, ChatModeration, ChatReaction
from app.services.chat_service import ChatError, authenticate_identity, check_chat_access, chat_hub
from app.services.chat_extensions import ensure_chat_extension_schema

BASE = "/api/v1/chat-admin"


class ChatAdminTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        for model in (User, RefreshSession, ChatSettings, ChatRoom, ChatIdentity, ChatAttachment, ChatMessage, ChatReport, ChatModeration, ChatReaction, ChatMatrixState):
            model.__table__.create(self.engine)
        ensure_chat_extension_schema(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        now = datetime.utcnow()
        with self.Session.begin() as db:
            db.add_all([
                User(id=1, username="fixture-owner", email="owner@example.invalid", hashed_password="fixture-only", is_active=True, is_superuser=True),
                User(id=2, username="fixture-limited", email="limited@example.invalid", hashed_password="fixture-only", is_active=True, is_superuser=False),
                RefreshSession(user_id=1, jti="owner-session", expires_at=now+timedelta(days=1)),
                RefreshSession(user_id=2, jti="limited-session", expires_at=now+timedelta(days=1)),
                ChatSettings(id=1, enabled=True, allow_guest_read=True, allow_guest_write=True, allow_uploads=True),
                ChatRoom(id=1, slug="fixture", title="测试房间", kind="text", is_active=True, is_public=True),
                ChatIdentity(id=1, public_id=str(uuid4()), nickname="测试访客", role="guest", token_hash="f"*64, expires_at=now+timedelta(days=1)),
                ChatIdentity(id=2, public_id=str(uuid4()), nickname="测试站主", role="admin", token_hash="a"*64, expires_at=now+timedelta(days=1)),
                ChatMessage(id=1, room_id=1, identity_id=1, client_id=str(uuid4()), text="fixture-visible searchable"),
                ChatMessage(id=2, room_id=1, identity_id=2, client_id=str(uuid4()), text="second fixture"),
                ChatReport(id=1, room_id=1, message_id=1, reporter_id=1, reason="fixture report", status="pending"),
            ])
        app = FastAPI()
        app.include_router(chat_admin.router, prefix=BASE)
        def isolated():
            with self.Session() as db:
                yield db
        app.dependency_overrides[get_db] = isolated
        self.client = TestClient(app)
        self.owner = {"Authorization": "Bearer "+create_access_token("fixture-owner", user_id=1, refresh_jti="owner-session")}
        self.limited = {"Authorization": "Bearer "+create_access_token("fixture-limited", user_id=2, refresh_jti="limited-session")}
        self.block = patch.object(application_engine, "connect", side_effect=AssertionError("operator DB forbidden"))
        self.broadcast = patch.object(chat_hub, "broadcast", new_callable=AsyncMock)
        self.disconnect = patch.object(chat_hub, "disconnect_identity", new_callable=AsyncMock)
        self.disconnect_room = patch.object(chat_hub, "disconnect_room", new_callable=AsyncMock)
        self.block.start()
        self.events = self.broadcast.start()
        self.kick = self.disconnect.start()
        self.close_room = self.disconnect_room.start()

    def tearDown(self):
        self.disconnect_room.stop()
        self.disconnect.stop()
        self.broadcast.stop()
        self.block.stop()
        self.client.close()
        self.engine.dispose()

    def call(self, method, path, **kw):
        return self.client.request(method, BASE+path, headers=self.owner, **kw)

    def test_real_jwt_permissions_and_no_guest_token_or_hashes(self):
        paths = ["/settings","/rooms","/messages","/identities","/restrictions","/reports","/stats"]
        for path in paths:
            self.assertEqual(self.client.get(BASE+path).status_code, 401)
            self.assertEqual(self.client.get(BASE+path, headers=self.limited).status_code, 403)
            self.assertEqual(self.client.get(BASE+path, headers={"Authorization":"Bearer eychat_fixture"}).status_code, 401)
            response = self.call("GET", path)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertNotIn("token_hash", response.text)
            self.assertNotIn("f"*64, response.text)
        self.assertEqual(self.client.post(BASE+"/messages/1/retract",headers=self.limited).status_code,403)
        self.assertEqual(self.client.patch(BASE+"/settings",headers=self.limited,json={"enabled":False}).status_code,403)
        with patch.object(chat_hub,"online_snapshot",return_value={1:2}):
            state=self.call("GET","/stats").json()
            self.assertEqual(state["online_room_seats"],2)
            self.assertEqual(state["pending_reports"],1)

    def test_settings_and_room_crud_preserve_history(self):
        r=self.call("PATCH","/settings",json={"allow_uploads":False,"max_message_length":300})
        self.assertEqual(r.status_code,200,r.text)
        self.assertFalse(r.json()["allow_uploads"])
        self.assertEqual(self.call("PATCH","/settings",json={"max_message_length":2001}).status_code,422)
        self.assertEqual(self.call("PATCH","/settings",json={"matrix_enabled":True}).status_code,422)
        self.assertEqual(self.call("PATCH","/settings",json={"allow_guest_read":False}).status_code,200)
        with self.Session() as db:
            for write in (False, True):
                with self.assertRaises(ChatError):
                    check_chat_access(db,db.get(ChatIdentity,1),db.get(ChatRoom,1),write=write)
            check_chat_access(db,db.get(ChatIdentity,2),db.get(ChatRoom,1),write=True)
        self.assertEqual(self.call("PATCH","/settings",json={"allow_guest_read":True}).status_code,200)
        self.assertEqual(self.call("POST","/rooms",json={"slug":"https://bad","title":"bad"}).status_code,422)
        created=self.call("POST","/rooms",json={"slug":"extra","title":"空房间","announcement":"测试公告"})
        self.assertEqual(created.status_code,201,created.text)
        room_id=created.json()["id"]
        self.assertEqual(self.call("PATCH",f"/rooms/{room_id}",json={"announcement":"新公告"}).json()["announcement"],"新公告")
        self.assertEqual(self.call("DELETE",f"/rooms/{room_id}").status_code,409)
        self.assertEqual(self.call("PATCH",f"/rooms/{room_id}",json={"is_active":False}).status_code,200)
        self.close_room.assert_awaited_with(room_id)
        with self.Session.begin() as db:
            db.add(ChatMatrixState(id=1,room_mappings=[{"room_id":room_id,"matrix_room_id":"!fixture:example.invalid"}]))
        self.assertEqual(self.call("DELETE",f"/rooms/{room_id}").status_code,409)
        with self.Session.begin() as db:
            db.get(ChatMatrixState,1).room_mappings=[]
        self.assertEqual(self.call("DELETE",f"/rooms/{room_id}").status_code,200)
        self.assertEqual(self.call("PATCH","/rooms/1",json={"is_active":False}).status_code,200)
        self.assertEqual(self.call("DELETE","/rooms/1").status_code,409)
        self.assertEqual(self.call("GET","/messages").json()["total"],2)

    def test_search_pagination_pin_retract_and_broadcast(self):
        self.assertEqual(self.call("GET","/messages",params={"page":1,"size":1}).json()["items"][0]["id"],2)
        found=self.call("GET","/messages",params={"q":"searchable"}).json()
        self.assertEqual(found["total"],1)
        self.assertEqual(found["items"][0]["author"]["nickname"],"测试访客")
        pinned=self.call("POST","/messages/1/pin",json={"pinned":True})
        self.assertTrue(pinned.json()["is_pinned"])
        self.assertEqual(self.events.await_args.args[1]["type"],"pin")
        retracted=self.call("POST","/messages/1/retract")
        self.assertEqual(retracted.status_code,200,retracted.text)
        self.assertEqual(retracted.json()["text"],"")
        self.assertFalse(retracted.json()["is_pinned"])
        self.assertEqual(self.events.await_args.args[1]["type"],"retract")
        self.assertEqual(self.events.await_args.args[1]["message"]["text"],"")
        self.assertEqual(self.call("POST","/messages/1/pin",json={"pinned":True}).status_code,409)
        self.assertEqual(self.call("GET","/messages",params={"q":"searchable"}).json()["total"],0)
        with self.Session() as db:
            self.assertEqual(db.get(ChatMessage,1).retracted_by_admin_id,1)

    def test_real_policy_mute_ban_lift_scope_and_role_guard(self):
        payload={"identity_id":1,"room_id":1,"kind":"mute","reason":"fixture","duration_minutes":60}
        muted=self.call("POST","/restrictions",json=payload)
        self.assertEqual(muted.status_code,201,muted.text)
        with self.Session() as db:
            guest=db.get(ChatIdentity,1);room=db.get(ChatRoom,1)
            check_chat_access(db,guest,room)
            with self.assertRaises(ChatError) as exc:
                check_chat_access(db,guest,room,write=True)
            self.assertEqual(exc.exception.code,"muted")
        self.assertEqual(self.call("POST","/restrictions",json=payload).status_code,409)
        rid=muted.json()["id"]
        self.assertEqual(self.call("POST",f"/restrictions/{rid}/lift").status_code,200)
        with self.Session() as db:
            check_chat_access(db,db.get(ChatIdentity,1),db.get(ChatRoom,1),write=True)
        ban=self.call("POST","/restrictions",json={**payload,"room_id":None,"kind":"ban","duration_minutes":None})
        self.assertEqual(ban.status_code,201,ban.text)
        self.kick.assert_awaited_with(1,room_id=None)
        with self.Session() as db:
            with self.assertRaises(ChatError) as exc:
                check_chat_access(db,db.get(ChatIdentity,1),db.get(ChatRoom,1))
            self.assertEqual(exc.exception.code,"banned")
        self.assertEqual(self.call("POST","/restrictions",json={**payload,"identity_id":2}).status_code,403)
        self.assertEqual(self.call("POST","/restrictions",json={**payload,"reason":"  "}).status_code,422)

    def test_reports_explicit_review_and_no_automatic_retract(self):
        items=self.call("GET","/reports").json()["items"]
        self.assertEqual(items[0]["reason"],"fixture report")
        self.assertEqual(self.call("POST","/reports/1/review",json={"status":"reviewed","review_note":"fixture note"}).status_code,200)
        self.assertEqual(self.call("GET","/reports").json()["total"],0)
        self.assertEqual(self.call("GET","/reports",params={"status":"reviewed"}).json()["items"][0]["review_note"],"fixture note")
        with self.Session() as db:
            self.assertIsNone(db.get(ChatMessage,1).retracted_at)

    def test_matrix_opt_in_retraction_queues_redaction_no_network(self):
        with self.Session.begin() as db:
            db.get(ChatMessage,1).bridge_opt_in=True
        with patch("app.services.chat_matrix.enqueue_local_redaction") as queue:
            response=self.call("POST","/messages/1/retract")
            self.assertEqual(response.status_code,200,response.text)
            queue.assert_called_once()
            self.assertEqual(queue.call_args.args[1].id,1)

    def test_owner_session_real_jwt_exchange_not_guest_or_long_lived(self):
        self.assertEqual(self.client.post(BASE+"/owner-session").status_code,401)
        self.assertEqual(self.client.post(BASE+"/owner-session",headers=self.limited).status_code,403)
        self.assertEqual(self.client.post(BASE+"/owner-session",headers={"Authorization":"Bearer eychat_fixture"}).status_code,401)
        response=self.call("POST","/owner-session")
        self.assertEqual(response.status_code,201,response.text)
        result=response.json()
        self.assertEqual(set(result),{"token","identity","expires_at"})
        self.assertEqual(result["identity"]["role"],"admin")
        self.assertTrue(result["token"].startswith("eychat_"))
        self.assertNotIn(self.owner["Authorization"].split(" ",1)[1],response.text)
        self.assertIn("no-store",response.headers["cache-control"])
        with self.Session() as db:
            identity=authenticate_identity(db,result["token"])
            self.assertEqual(identity.admin_user_id,1)
            self.assertLessEqual(identity.expires_at,datetime.utcnow()+timedelta(minutes=30))
            self.assertNotEqual(identity.token_hash,result["token"])
            check_chat_access(db,identity,db.get(ChatRoom,1),write=True)
