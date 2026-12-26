"""Integration test using SQLite memory and synthetic metadata; never a live DB."""
import json,os,unittest,hashlib
from datetime import datetime,timedelta
from uuid import uuid4
os.environ.setdefault("ENV_FILE",".env.test")
os.environ.setdefault("ENVIRONMENT","development")
os.environ.setdefault("DATABASE_URL","mysql+pymysql://test:test@127.0.0.1:1/radio_isolated")
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import Session
from app.models.base import Base
from app.models.chat import ChatRoom,ChatIdentity,ChatSettings
from app.models.user import User
from app.models.music import MusicTrack,MusicLibrary
from app.models.chat_radio import ensure_chat_radio_schema
from app.services.chat_service import ensure_chat_schema
from app.api.v1.chat_radio import router,admin_router,get_db,require_chat_manager

class RadioApiTests(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine("sqlite://",poolclass=StaticPool,connect_args={"check_same_thread":False})
        Base.metadata.create_all(self.engine,tables=[User.__table__,MusicLibrary.__table__,MusicTrack.__table__])
        ensure_chat_schema(self.engine);ensure_chat_radio_schema(self.engine)
        self.tokens={role:"eychat_"+letter*43 for role,letter in [("a","A"),("b","B"),("admin","C")]}
        with Session(self.engine) as db:
            db.get(ChatSettings,1).radio_enabled=True
            user=User(username="owner",email="owner@example.invalid",hashed_password="unused",is_active=True,is_superuser=True)
            db.add(user);db.flush()
            for name,token in self.tokens.items():
                db.add(ChatIdentity(public_id=name,nickname=name,role="admin" if name=="admin" else "guest",admin_user_id=user.id if name=="admin" else None,expires_at=datetime.utcnow()+timedelta(days=1),token_hash=hashlib.sha256(token.encode()).hexdigest()))
            db.add(ChatRoom(id=2,slug="second",title="Second",is_public=True,is_active=True))
            public=MusicLibrary(title="Fixture",netease_playlist_id="p1",netease_url="https://example.invalid/",is_public=True,is_active=True)
            private=MusicLibrary(title="Private",netease_playlist_id="p2",netease_url="https://example.invalid/",is_public=False,is_active=True)
            db.add_all([public,private]);db.flush()
            for i,library in [(1,public),(2,public),(3,private),(4,public)]:
                db.add(MusicTrack(id=i,library_id=library.id,title=f"Fixture {i}",artist="Fixture",netease_id=str(i),netease_url="https://example.invalid/",is_active=True))
            db.commit()
        self.prior=os.environ.get("CHAT_RADIO_TRACKS")
        os.environ["CHAT_RADIO_TRACKS"]=json.dumps({str(i):{"audio_url":f"/music/radio/fixture-{i}.wav","duration_ms":10000} for i in [1,2,3]})
        self.app=FastAPI();self.app.include_router(router,prefix="/public/chat");self.app.include_router(admin_router,prefix="/api/v1/chat")
        def db_dep():
            with Session(self.engine) as db:yield db
        self.app.dependency_overrides[get_db]=db_dep
        self.client=TestClient(self.app)
    def tearDown(self):
        self.client.close();self.engine.dispose()
        if self.prior is None:os.environ.pop("CHAT_RADIO_TRACKS",None)
        else:os.environ["CHAT_RADIO_TRACKS"]=self.prior
    def call(self,method,path,role="a",room=1,**kwargs):
        return self.client.request(method,f"/public/chat/rooms/{room}/radio"+path,headers={"Authorization":"Bearer "+self.tokens[role]},**kwargs)
    def add(self,track,role="a",key=None,room=1):
        return self.call("POST","/requests",role,room,json={"track_id":track,"request_id":key or str(uuid4())})
    def ctl(self,action,role="admin",key=None):
        return self.call("POST","/control",role,json={"action":action,"request_id":key or str(uuid4())})
    def test_two_clients_and_rooms(self):
        self.assertEqual(self.add(1).status_code,200)
        key=str(uuid4());self.assertEqual(self.add(2,key=key).status_code,200);self.assertEqual(self.add(2,key=key).status_code,200)
        a=self.call("GET","").json();b=self.call("GET","","b").json()
        self.assertEqual(a["current"],b["current"]);self.assertEqual(a["queue"],b["queue"]);self.assertEqual(len(a["queue"]),1)
        self.assertIsNone(self.call("GET","",room=2).json()["current"])
        self.assertEqual(self.call("DELETE","/requests/"+key,"b").status_code,403)
        self.assertEqual(self.call("DELETE","/requests/"+key).status_code,200)
        self.assertEqual(self.call("DELETE","/requests/"+key).status_code,200)
    def test_auth_and_pause(self):
        self.assertEqual(self.client.get("/public/chat/rooms/1/radio").status_code,401)
        self.assertEqual(self.add(1).status_code,200);self.assertEqual(self.add(2).status_code,200)
        self.assertEqual(self.ctl("skip","a").status_code,403)
        self.assertTrue(self.ctl("pause").json()["paused"])
        self.assertFalse(self.ctl("resume").json()["paused"])
        key=str(uuid4())
        self.assertEqual(self.ctl("skip",key=key).json()["current"]["track"]["id"],2)
        self.assertEqual(self.ctl("skip",key=key).json()["current"]["track"]["id"],2)
        self.assertEqual(self.client.get("/api/v1/chat/rooms/1/radio",headers={"Authorization":"Bearer "+self.tokens["admin"]}).status_code,401)
    def test_only_public_and_explicit_sources(self):
        tracks=self.call("GET","/tracks").json()["tracks"];self.assertEqual({t["id"] for t in tracks if t["playable"]},{1,2})
        self.assertNotIn(3,[t["id"] for t in tracks]);self.assertFalse(next(t for t in tracks if t["id"]==4)["playable"])
        for i in [3,4]:self.assertEqual(self.add(i).status_code,422)
        self.assertEqual(self.call("POST","/requests",json={"track_id":1,"request_id":str(uuid4()),"audio_url":"https://example.invalid/audio.mp3"}).status_code,422)
        self.assertEqual(self.add(1).status_code,200)
        os.environ["CHAT_RADIO_TRACKS"]="{}"
        self.assertIsNone(self.call("GET","").json()["current"])
    def test_disabled_is_enforced(self):
        self.add(1)
        with Session(self.engine) as db:db.get(ChatSettings,1).radio_enabled=False;db.commit()
        result=self.call("GET","").json();self.assertFalse(result["enabled"]);self.assertIsNone(result["current"])
        self.assertEqual(self.add(2).status_code,403)
        self.assertEqual(self.ctl("skip").status_code,403)
        self.assertTrue(all(not t["playable"] and t["audio_url"] is None for t in self.call("GET","/tracks").json()["tracks"]))

    def test_queue_vote_two_distinct_identities(self):
        self.add(1);target=str(uuid4());self.add(2,key=target)
        path="/requests/"+target+"/vote"
        op=str(uuid4())
        body={"request_id":op,"vote":True}
        self.assertEqual(self.call("POST",path,json=body).json()["current"]["track"]["id"],1)
        self.assertEqual(self.call("POST",path,json=body).json()["queue"][0]["votes"],["a"])
        self.assertEqual(self.call("POST",path,json={"request_id":str(uuid4()),"vote":True}).json()["queue"][0]["votes"],["a"])
        self.assertEqual(self.call("POST",path,"b",json={"request_id":str(uuid4()),"vote":True}).json()["current"]["track"]["id"],2)

    def test_library_search_history_and_lyrics(self):
        search=self.call("GET","/tracks?q=Fixture+2&page=1&size=1").json()
        self.assertEqual([t["id"] for t in search["tracks"]],[2])
        self.assertEqual(self.call("GET","/tracks?track_id=3").json()["tracks"],[])
        self.assertEqual(self.call("GET","/tracks?q=%25").json()["tracks"],[])
        pid=str(uuid4())
        body={"revision":0,"favorites":[1,4],"playlists":[{"id":pid,"name":"Fixture playlist","track_ids":[1,2]}]}
        self.assertEqual(self.call("PUT","/library",json=body).status_code,200)
        library=self.call("GET","/library",room=2).json()
        self.assertEqual(library["favorites"],[1,4])
        self.assertEqual(self.call("GET","/library","b").json()["favorites"],[])
        self.assertEqual(self.call("PUT","/library",json=body).status_code,409)
        bad={**body,"revision":1,"favorites":[3]}
        self.assertEqual(self.call("PUT","/library",json=bad).status_code,422)
        self.assertEqual(self.ctl("rotation-sequence").json()["current"]["track"]["id"],1)
        self.assertEqual(self.ctl("skip").json()["current"]["track"]["id"],2)
        self.assertEqual(self.call("GET","/history").json()["items"][0]["track_id"],1)
        self.assertEqual(self.call("GET","/history",room=2).json()["items"],[])
        with Session(self.engine) as db:
            db.get(MusicTrack,1).lyrics="[00:00.10]Synthetic words";db.commit()
        self.assertEqual(self.call("GET","/tracks/1/lyrics").json(),{"lines":[]})
        approved=json.loads(os.environ["CHAT_RADIO_TRACKS"])
        approved["1"]["lyrics_authorized"]=True
        os.environ["CHAT_RADIO_TRACKS"]=json.dumps(approved)
        self.assertEqual(self.call("GET","/tracks/1/lyrics").json(),{"lines":[{"at_ms":100,"text":"Synthetic words"}]})

if __name__=="__main__":unittest.main()


