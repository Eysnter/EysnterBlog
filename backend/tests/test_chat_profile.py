"""Authenticated profile and room-scoped stats, isolated SQLite only."""
import unittest
from datetime import datetime,timedelta
from uuid import uuid4
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker
from app.core.database import get_db
from app.api.v1.chat_profile import router,admin_router
from app.models.chat_profile import ChatProfile
from app.models.chat import ChatIdentity,ChatRoom,ChatMessage,ChatReaction,ChatSettings,ChatModeration,ChatAttachment,ChatMessageAttachment
from app.services.chat_service import _token
from app.services.chat_extensions import NEW_MODELS
from app.api.v1.chat_admin import require_chat_manager

class ProfileTest(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
        for model in (ChatIdentity,ChatRoom,ChatMessage,ChatReaction,ChatProfile,ChatSettings,ChatModeration,ChatAttachment,*NEW_MODELS):
            model.__table__.create(self.engine)
        self.Session=sessionmaker(bind=self.engine)
        self.raw="eychat_"+"a"*43
        now=datetime.utcnow()
        with self.Session.begin() as db:
            db.add_all([ChatSettings(id=1,enabled=True,allow_guest_read=True),ChatRoom(id=1,slug="a",title="public"),
                       ChatRoom(id=2,slug="b",title="private",is_public=False)])
            for i in (1,2,3):
                db.add(ChatIdentity(id=i,public_id=str(uuid4()),nickname=f"fixture-{i}",token_hash=_token(self.raw) if i==1 else str(i)*64,expires_at=now+timedelta(days=1)))
            for i,room,author,text,retracted in [(1,1,1,"你好",False),(2,1,2,"reply",False),(3,1,1,"hidden",True),(4,2,3,"private",False)]:
                db.add(ChatMessage(id=i,room_id=room,identity_id=author,client_id=str(uuid4()),text=text,retracted_at=now if retracted else None,reply_to_id=1 if i==2 else None))
            db.add(ChatReaction(message_id=1,identity_id=2,emoji="👍"))
            for i,kind in ((10,"image"),(11,"image"),(12,"audio")):
                db.add(ChatAttachment(id=i,room_id=1,identity_id=1,storage_key=str(i)*16,mime="image/webp" if kind=="image" else "audio/wav",size=10,width=1,height=1,kind=kind))
                db.add(ChatMessageAttachment(message_id=1,attachment_id=i,position=i-10))
            db.flush()
            db.get(ChatMessage,1).attachment_id=10
        app=FastAPI();app.include_router(router);app.include_router(admin_router,prefix="/admin")
        def db_dep():
            with self.Session() as db:yield db
        app.dependency_overrides[get_db]=db_dep
        self.client=TestClient(app)
        self.h={"Authorization":"Bearer "+self.raw}
        self.base="/public/chat/profile"
    def tearDown(self):self.client.close();self.engine.dispose()
    def test_self_edit_and_badge_protection(self):
        path=self.base+"/me?room_id=1"
        self.assertEqual(self.client.get(path).status_code,401)
        self.assertEqual(self.client.patch(path,headers=self.h,json={"badge":"owner"}).status_code,422)
        r=self.client.patch(path,headers=self.h,json={"status":"开心","bio":"你好世界","nickname":"小猫","availability":"away"})
        self.assertEqual(r.status_code,200,r.text);self.assertEqual(r.json()["identity"]["nickname"],"小猫")
        self.assertEqual(r.json()["availability"],"away");self.assertNotIn("token_hash",r.text)
        self.assertEqual(self.client.patch(path,headers=self.h,json={"nickname":"管理员"}).status_code,422)
        self.assertEqual(self.client.patch(path,headers=self.h,json={"avatar_url":"https://evil.invalid/a"}).status_code,422)
        self.assertEqual(self.client.patch("/admin/profiles/1",headers=self.h,json={"badge":"友邻"}).status_code,401)
        self.client.app.dependency_overrides[require_chat_manager]=lambda:object()
        r=self.client.patch("/admin/profiles/1",json={"badge":"友邻","badge_color":"gold","clear_status":True})
        self.assertEqual(r.status_code,200,r.text);self.assertEqual(r.json()["badge"],"友邻");self.assertEqual(r.json()["status"],"")
    def test_stats_history_and_private_isolation(self):
        r=self.client.get(self.base+"/stats?room_id=1&days=7",headers=self.h)
        self.assertEqual(r.status_code,200,r.text);x=r.json();self.assertEqual(x["room"]["messages"],2)
        self.assertEqual(x["self"]["messages"],1);self.assertEqual(x["self"]["characters"],2);self.assertEqual(x["self"]["images"],2)
        self.assertEqual(x["self"]["replies_received"],1);self.assertEqual(x["self"]["reactions_received"],1)
        self.assertEqual(len(x["room"]["timeline"]),7)
        self.assertEqual(self.client.get(self.base+"/stats?room_id=1&days=8",headers=self.h).status_code,422)
        self.assertEqual(self.client.get(self.base+"/stats?room_id=2",headers=self.h).status_code,403)
        self.assertEqual(self.client.get(self.base+"/users/3?room_id=1",headers=self.h).status_code,404)
        self.assertEqual(self.client.get(self.base+"/users/2?room_id=1",headers=self.h).status_code,200)
        r=self.client.get(self.base+"/records?room_id=1",headers=self.h)
        self.assertEqual([m["id"] for m in r.json()["items"]],[1])
        with self.Session.begin() as db:db.get(ChatSettings,1).allow_guest_read=False
        self.assertEqual(self.client.get(self.base+"/stats?room_id=1",headers=self.h).status_code,403)

