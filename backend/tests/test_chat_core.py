"""Offline chat API and WebSocket regression: SQLite in-memory, temporary media only."""
from datetime import timedelta
from io import BytesIO
from uuid import uuid4
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from PIL import Image
from app.core.database import get_db
from app.models.chat import ChatIdentity,ChatModeration,ChatMessage,ChatRoom,ChatSettings,ChatReaction
from app.services.chat_service import ensure_chat_schema,chat_hub,_RATE_BUCKETS,utcnow
from app.api.v1.chat_public import router

ORIGIN="http://127.0.0.1:13471"

@pytest.fixture
def fixture(tmp_path,monkeypatch):
    monkeypatch.setenv("BLOG_CHAT_UPLOAD_DIR",str(tmp_path/"chat"))
    engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
    ensure_chat_schema(engine);ensure_chat_schema(engine)
    _RATE_BUCKETS.clear();chat_hub.peers.clear()
    app=FastAPI();app.include_router(router)
    def override():
        with Session(engine) as db:yield db
    app.dependency_overrides[get_db]=override
    with TestClient(app) as client:yield client,engine
    chat_hub.peers.clear();engine.dispose()

def url(path=""):return "/public/chat"+path
def login(client,name="测试访客"):
    r=client.post(url("/session"),json={"nickname":name})
    assert r.status_code==200,r.text
    return r.json()
def headers(s):return {"Authorization":"Bearer "+s["token"],"Origin":ORIGIN}
def send(client,s,text="你好",**kv):
    data={"client_id":str(uuid4()),"text":text,**kv}
    r=client.post(url("/rooms/1/messages"),headers=headers(s),json=data)
    assert r.status_code==200,r.text
    return r.json(),data

def test_schema_guest_token_and_no_private_info(fixture):
    client,engine=fixture
    assert "chat_reactions" in inspect(engine).get_table_names()
    room=client.get(url("/rooms")).json()["items"][0];assert room["slug"]=="chat"
    s=login(client);assert s["identity"]["role"]=="guest"
    assert "token_hash" not in s["identity"]
    with Session(engine) as db:
        row=db.get(ChatIdentity,s["identity"]["id"])
        assert row.token_hash!=s["token"] and len(row.token_hash)==64
    assert client.post(url("/session"),json={"nickname":"fake","role":"admin"}).status_code==422
    assert client.post(url("/session"),json={"nickname":"站长"}).status_code==422
    assert client.post(url("/session"),json={"nickname":"test","avatar_url":"http://127.0.0.1/a"}).status_code==422
    renewed=client.post(url("/session"),json={"nickname":"新的昵称"},headers=headers(s)).json()
    assert renewed["identity"]["id"]==s["identity"]["id"] and renewed["token"]==s["token"]
    assert client.get(url("/rooms"),headers={"Origin":"https://evil.invalid"}).status_code==403

def test_room_history_search_reply_retract_and_idempotency(fixture):
    client,engine=fixture;s=login(client);other=login(client,"另一个访客")
    a,payload=send(client,s,"第一条安全消息")
    d=client.post(url("/rooms/1/messages"),headers=headers(s),json=payload).json();assert d["id"]==a["id"]
    b,_=send(client,other,"回应",reply_to_id=a["id"])
    assert b["reply_to"]["id"]==a["id"]
    page=client.get(url("/rooms/1/messages"),params={"limit":1}).json()
    assert page["items"][0]["id"]==b["id"] and page["has_more"]
    assert client.get(url("/rooms/1/messages"),params={"q":"安全"}).json()["items"][0]["id"]==a["id"]
    assert client.post(url(f"/rooms/1/messages/{a['id']}/retract"),headers=headers(other)).status_code==403
    out=client.post(url(f"/rooms/1/messages/{a['id']}/retract"),headers=headers(s)).json()
    assert out["text"]=="" and out["retracted_at"]
    assert client.get(url("/rooms/1/messages"),params={"q":"安全"}).json()["items"]==[]
    with Session(engine) as db:
        db.add(ChatRoom(slug="private",title="private",is_public=False));db.commit();rid=db.query(ChatRoom).filter_by(slug="private").one().id
    assert client.get(url(f"/rooms/{rid}/messages"),headers=headers(s)).status_code==403

def test_mute_ban_and_expiry(fixture):
    client,engine=fixture;s=login(client);id_=s["identity"]["id"]
    with Session(engine) as db:
        db.add(ChatModeration(identity_id=id_,kind="mute",room_id=1,is_active=True));db.commit()
    p={"text":"blocked","client_id":str(uuid4())}
    assert client.post(url("/rooms/1/messages"),headers=headers(s),json=p).json()["detail"]["code"]=="muted"
    with Session(engine) as db:
        r=db.query(ChatModeration).first();r.expires_at=utcnow()-timedelta(seconds=1);db.commit()
    assert client.post(url("/rooms/1/messages"),headers=headers(s),json=p).status_code==200
    with Session(engine) as db:
        db.add(ChatModeration(identity_id=id_,kind="ban",is_active=True));db.commit()
    assert client.get(url("/rooms/1/messages"),headers=headers(s)).json()["detail"]["code"]=="banned"
    assert client.post(url("/session"),headers=headers(s),json={"nickname":"换昵称"}).status_code==403

def test_reaction_report_and_disabled_settings(fixture):
    client,engine=fixture;s=login(client);b=login(client,"访客B")
    a,_=send(client,s);p=url(f"/rooms/1/messages/{a['id']}/reactions")
    for _ in range(2):
        assert client.post(p,headers=headers(b),json={"emoji":"👍","active":True}).json()["reactions"][0]["count"]==1
    assert client.get(url("/rooms/1/messages"),headers=headers(b)).json()["items"][0]["reactions"][0]["active"] is True
    assert client.post(p,headers=headers(b),json={"emoji":"👍","active":False}).json()["reactions"]==[]
    r=client.post(url("/rooms/1/reports"),headers=headers(b),json={"message_id":a["id"],"reason":"测试举报"}).json()
    assert r==client.post(url("/rooms/1/reports"),headers=headers(b),json={"message_id":a["id"],"reason":"重复"}).json()
    with Session(engine) as db:
        cfg=db.get(ChatSettings,1);cfg.enabled=False;db.commit()
    assert client.get(url("/settings")).json()["enabled"] is False
    assert client.get(url("/rooms/1/messages")).status_code==503

def test_safe_image_upload_and_read_control(fixture):
    client,engine=fixture;s=login(client);other=login(client,"访客C")
    assert client.post(url("/attachments"),headers=headers(s),files={"file":("bad.svg",b"<svg/>","image/svg+xml")},data={"room_id":1}).status_code==415
    b=BytesIO();Image.new("RGB",(20,10),(30,80,120)).save(b,"PNG")
    response=client.post(url("/attachments"),headers=headers(s),files={"file":("test.png",b.getvalue(),"image/png")},data={"room_id":1})
    assert response.status_code==200,response.text
    a=response.json();assert a["mime"]=="image/webp" and a["width"]==20
    ap=url(f"/attachments/{a['id']}")
    assert client.get(ap).status_code==404
    assert client.get(ap,headers=headers(other)).status_code==404
    assert client.get(ap,headers=headers(s)).status_code==200
    m,_=send(client,s,"",attachment_id=a["id"]);assert m["attachment"]["id"]==a["id"]
    content=client.get(ap);assert content.status_code==200 and content.headers["content-type"]=="image/webp"
    assert content.content.startswith(b"RIFF")
    client.post(url(f"/rooms/1/messages/{m['id']}/retract"),headers=headers(s))
    assert client.get(ap).status_code==404

def test_real_websocket_auth_send_typing_retract_presence(fixture):
    client,engine=fixture;s=login(client);other=login(client,"访客D")
    with client.websocket_connect(url("/ws"),headers={"origin":ORIGIN}) as ws:
        ws.send_json({"type":"auth","token":s["token"],"room_id":1})
        assert ws.receive_json()["type"]=="ready";assert ws.receive_json()["online_count"]==1
        assert client.get(url("/rooms/1/presence")).json()["online_count"]==1
        with client.websocket_connect(url("/ws"),headers={"origin":ORIGIN}) as peer:
            peer.send_json({"type":"auth","token":other["token"],"room_id":1})
            assert peer.receive_json()["type"]=="ready"
            assert peer.receive_json()["online_count"]==2
            assert ws.receive_json()["online_count"]==2
            ws.send_json({"type":"typing","active":True})
            assert peer.receive_json()["type"]=="typing";assert ws.receive_json()["type"]=="typing"
            ws.send_json({"type":"message","text":"实时消息","client_id":str(uuid4())})
            received=peer.receive_json();assert received["message"]["text"]=="实时消息"
            assert ws.receive_json()["message"]["id"]==received["message"]["id"]
            assert client.post(url(f"/rooms/1/messages/{received['message']['id']}/retract"),headers=headers(s)).status_code==200
            assert peer.receive_json()["type"]=="retract";assert ws.receive_json()["type"]=="retract"
        assert ws.receive_json()["online_count"]==1
    assert client.get(url("/rooms/1/presence")).json()["online_count"]==0

def test_matrix_independent_config_controls_opt_in(fixture,monkeypatch):
    from app.services import chat_matrix
    client,engine=fixture;s=login(client)
    # Legacy ChatSettings.matrix_enabled remains false while the actual bridge can be enabled.
    with Session(engine) as db:
        assert db.get(ChatSettings,1).matrix_enabled is False
    called=[]
    monkeypatch.setattr(chat_matrix,"public_status",lambda db,room_id:{"enabled":True})
    def enqueue(db,message):
        called.append((message.room_id,message.text,message.bridge_opt_in));return True
    monkeypatch.setattr(chat_matrix,"enqueue_local_message",enqueue)
    m,_=send(client,s,"互联测试",bridge_opt_in=True)
    assert m["bridge_queued"] is True and called==[(1,"互联测试",True)]
    monkeypatch.setattr(chat_matrix,"public_status",lambda db,room_id:{"enabled":False})
    response=client.post(url("/rooms/1/messages"),headers=headers(s),json={"client_id":str(uuid4()),"text":"blocked","bridge_opt_in":True})
    assert response.status_code==409 and response.json()["detail"]["code"]=="bridge_disabled"

def test_guest_read_disable_applies_to_authenticated_guests(fixture):
    client,engine=fixture;s=login(client)
    with Session(engine) as db:
        cfg=db.get(ChatSettings,1);cfg.allow_guest_read=False;db.commit()
    assert client.get(url("/rooms"),headers=headers(s)).json()["items"]==[]
    assert client.get(url("/rooms/1/messages"),headers=headers(s)).json()["detail"]["code"]=="guest_read_disabled"
    assert client.post(url("/rooms/1/messages"),headers=headers(s),json={"client_id":str(uuid4()),"text":"blocked"}).json()["detail"]["code"]=="guest_read_disabled"
    assert client.post(url("/session"),json={"nickname":"fresh"}).status_code==403
    assert client.get(url("/rooms/1/presence"),headers=headers(s)).status_code==403
    from app.models.user import User
    from app.models.refresh_session import RefreshSession
    from app.core.security import create_access_token
    User.__table__.create(engine,checkfirst=True)
    RefreshSession.__table__.create(engine,checkfirst=True)
    with Session(engine) as db:
        admin=User(username="owner",email="fixture@example.invalid",hashed_password="fixture-only",is_active=True,is_superuser=True)
        db.add(admin);db.flush()
        db.add(RefreshSession(user_id=admin.id,jti="test-owner-refresh",expires_at=utcnow()+timedelta(minutes=15)))
        jwt=create_access_token(admin.username,user_id=admin.id,refresh_jti="test-owner-refresh")
        db.commit()
    owner=client.post(url("/session"),json={"nickname":"owner"},headers={"Authorization":"Bearer "+jwt,"Origin":ORIGIN})
    assert owner.status_code==200 and owner.json()["identity"]["role"]=="admin"
    assert client.get(url("/rooms/1/messages"),headers=headers(owner.json())).status_code==200
    assert client.get(url("/rooms"),headers=headers(owner.json())).json()["items"][0]["id"]==1

def test_ws_guest_loses_access_after_read_disabled(fixture):
    client,engine=fixture;s=login(client)
    with client.websocket_connect(url("/ws"),headers={"origin":ORIGIN}) as ws:
        ws.send_json({"type":"auth","token":s["token"],"room_id":1})
        assert ws.receive_json()["type"]=="ready";assert ws.receive_json()["type"]=="presence"
        with Session(engine) as db:
            cfg=db.get(ChatSettings,1);cfg.allow_guest_read=False;db.commit()
        ws.send_json({"type":"ping"})
        assert ws.receive_json()["code"]=="guest_read_disabled"
