"""Matrix bridge regression without any real homeserver or MySQL request."""
import asyncio
import json
from datetime import datetime,timedelta
from uuid import uuid4
import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.models.chat import ChatSettings,ChatRoom,ChatIdentity,ChatMessage,ChatModeration,ChatReaction,ChatAttachment,ChatMessageAttachment,ChatMention,ChatReadReceipt,ChatPoll,ChatPollVote,ChatPollOption
from app.models.chat_matrix import ChatMatrixState,ChatMatrixEventMap,ChatMatrixOutbox
from app.services import chat_matrix as mx

HOST="matrix.example.com"
ORIGIN="https://"+HOST
BOT="@bridge:example.com"
ROOM="!public:example.com"
REMOTE="@guest:example.com"

@pytest.fixture
def factory(monkeypatch):
    monkeypatch.setenv("CHAT_MATRIX_ALLOWED_HOST",HOST)
    monkeypatch.setenv("CHAT_MATRIX_ACCESS_TOKEN","mock-test-token")
    engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
    for model in (ChatSettings,ChatRoom,ChatIdentity,ChatMessage,ChatModeration,ChatReaction,ChatAttachment,ChatMessageAttachment,ChatMention,ChatReadReceipt,ChatPoll,ChatPollOption,ChatPollVote):
        model.__table__.create(engine)
    mx.ensure_chat_matrix_schema(engine);mx.ensure_chat_matrix_schema(engine)
    factory=sessionmaker(bind=engine)
    with factory() as db:
        db.add(ChatSettings(id=1))
        db.add(ChatRoom(id=1,slug="public",title="Public",is_public=True,is_active=True,kind="text"))
        db.add(ChatRoom(id=2,slug="private",title="Private",is_public=False,is_active=True,kind="text"))
        db.add(ChatIdentity(id=1,public_id=str(uuid4()),nickname="Visitor",role="guest",source="local",token_hash="0"*64,expires_at=datetime.utcnow()+timedelta(days=1),is_active=True))
        db.commit()
    yield factory
    engine.dispose()


def configure_bridge(db):
    return mx.configure(db,enabled=True,homeserver=ORIGIN,bot_user_id=BOT,room_mappings=[{"room_id":1,"matrix_room_id":ROOM}])


def message(db,opt_in):
    value=ChatMessage(room_id=1,identity_id=1,client_id=str(uuid4()),text="local plain text",source="local",bridge_opt_in=opt_in)
    db.add(value);db.flush();return value


def event(eid,sender=REMOTE,body="hello",**extra):
    return {"type":"m.room.message","event_id":eid,"sender":sender,"content":{"msgtype":"m.text","body":body,**extra}}


class Homeserver:
    def __init__(self):
        self.requests=[];self.timeline=[];self.counter=0;self.fail_send=False;self.encrypted=False;self.sends=[];self.redactions=[];self.who=BOT;self.is_joined=True;self.join_rule="public"
    async def __call__(self,req):
        self.requests.append(req.url.path)
        assert req.url.host=="93.184.216.34"
        assert req.headers["Host"]==HOST and req.headers["Authorization"]=="Bearer mock-test-token"
        assert req.extensions["sni_hostname"]==HOST
        path=req.url.path
        if path.endswith("/whoami"):return httpx.Response(200,json={"user_id":self.who})
        if path.endswith("/joined_rooms"):return httpx.Response(200,json={"joined_rooms":[ROOM] if self.is_joined else []})
        if path.endswith("/state/m.room.encryption"):
            return httpx.Response(200,json={"algorithm":"m.megolm.v1.aes-sha2"}) if self.encrypted else httpx.Response(404,json={"errcode":"M_NOT_FOUND"})
        if path.endswith("/state/m.room.join_rules"):return httpx.Response(200,json={"join_rule":self.join_rule})
        if path.endswith("/sync"):
            self.counter+=1
            assert json.loads(req.url.params["filter"])["room"]["rooms"]==[ROOM]
            return httpx.Response(200,json={"next_batch":str(self.counter),"rooms":{"join":{ROOM:{"timeline":{"events":self.timeline}},"!unknown:example.com":{"timeline":{"events":[event("$outside")]}}}}})
        if "/send/" in path:
            self.sends.append((path,json.loads(req.content)))
            if self.fail_send:return httpx.Response(500,json={"errcode":"M_UNKNOWN"})
            return httpx.Response(200,json={"event_id":"$outbound"})
        if "/redact/" in path:
            self.redactions.append(path);return httpx.Response(200,json={"event_id":"$redact_out"})
        pytest.fail("unexpected external action: "+path)
    def client(self,origin,token):
        async def resolve(_):return ["93.184.216.34"]
        return mx.MatrixClient(origin,token,transport=httpx.MockTransport(self),resolver=resolve)
    async def tick(self,factory,notify=None):
        async def no_notify(*a):pass
        return await mx.poll_once(factory,client_factory=self.client,notify=notify or no_notify)


def test_disabled_by_default_and_config_requires_explicit_env(factory,monkeypatch):
    server=Homeserver()
    with factory() as db:
        assert mx.state_summary(db)["enabled"] is False
        assert not mx.public_status(db,1)["enabled"]
        row=message(db,True);assert not mx.enqueue_local_message(db,row);db.commit()
    asyncio.run(server.tick(factory));assert not server.requests
    with factory() as db:
        monkeypatch.delenv("CHAT_MATRIX_ACCESS_TOKEN")
        with pytest.raises(ValueError):configure_bridge(db)
        monkeypatch.setenv("CHAT_MATRIX_ACCESS_TOKEN","mock-test-token")
        with pytest.raises(ValueError):mx.configure(db,enabled=True,homeserver="https://unapproved.example.com",bot_user_id=BOT,room_mappings=[{"room_id":1,"matrix_room_id":ROOM}])
        with pytest.raises(ValueError):mx.configure(db,enabled=True,homeserver=ORIGIN,bot_user_id=BOT,room_mappings=[{"room_id":2,"matrix_room_id":ROOM}])
        out=configure_bridge(db);assert out["token_present"] and out["allowed_host"] and "mock-test-token" not in str(out)
        assert mx.public_status(db,1)["enabled"] and not mx.public_status(db,2)["enabled"]
        assert "homeserver" not in mx.public_status(db,1)


def test_bridge_both_directions_retry_dedup_and_redaction(factory):
    async def scenario():
        server=Homeserver();notifications=[]
        async def notify(_db,items):notifications.extend(items)
        with factory() as db:
            configure_bridge(db)
            plain=message(db,False);assert not mx.enqueue_local_message(db,plain)
            shared=message(db,True);assert mx.enqueue_local_message(db,shared);db.commit();sid=shared.id
        server.timeline=[event("$old",body="historical message")]
        await server.tick(factory,notify)
        with factory() as db:
            assert not db.query(ChatMessage).filter_by(source="matrix").all()
            assert mx.public_status(db,1)["connected"]
            # Enqueue a second local share to exercise deterministic retries.
            retry=message(db,True);assert mx.enqueue_local_message(db,retry);db.commit();rid=retry.id
        assert len(server.sends)==1
        server.fail_send=True
        server.timeline=[event("$fresh"),event("$fresh"),event("$bot",sender=BOT),event("$edit",**{"m.relates_to":{"rel_type":"m.replace"}}),event("$long",body="X"*1001),event("$media",msgtype="m.image")]
        await server.tick(factory,notify)
        with factory() as db:
            messages=db.query(ChatMessage).filter_by(source="matrix").all()
            assert len(messages)==1 and messages[0].text=="hello"
            ident=db.get(ChatIdentity,messages[0].identity_id)
            assert ident.source=="matrix" and ident.role=="matrix" and ident.expires_at<datetime.utcnow()
            assert not mx.enqueue_local_message(db,messages[0])
            mid=messages[0].id
            job=db.query(ChatMatrixOutbox).filter_by(local_message_id=rid,kind="send").one()
            assert job.attempts==1 and job.state=="pending"
            txn=job.txn_id;job.next_attempt_at=datetime.utcnow()-timedelta(seconds=2);db.commit()
        server.fail_send=False
        async def send_new(req):
            return await server(req)
        # Distinct event id for different (local message) transaction.
        original=server.__class__.__call__
        async def varied(self,req):
            result=await original(self,req)
            if "/send/" in req.url.path and result.status_code==200:return httpx.Response(200,json={"event_id":"$outbound_retry"})
            return result
        server.__class__.__call__=varied
        try:
            server.timeline=[event("$fresh"),{"type":"m.room.redaction","event_id":"$red_in","sender":REMOTE,"content":{"redacts":"$fresh"}},{"type":"m.room.redaction","event_id":"$red_first","sender":REMOTE,"redacts":"$future","content":{}},event("$future")]
            await server.tick(factory,notify)
        finally:server.__class__.__call__=original
        assert server.sends[-1][0].endswith(txn) and server.sends[-2][0].endswith(txn)
        with factory() as db:
            assert db.query(ChatMessage).filter_by(source="matrix").count()==1
            assert db.get(ChatMessage,mid).retracted_at is not None
            assert db.query(ChatMatrixOutbox).filter_by(local_message_id=rid,kind="send").one().state=="sent"
            shared=db.get(ChatMessage,sid);shared.retracted_at=datetime.utcnow();assert mx.enqueue_local_redaction(db,shared);db.commit()
        await server.tick(factory,notify)
        assert any("$outbound" in p for p in server.redactions)
        assert (1,mid,"message") in notifications and (1,mid,"retract") in notifications
        with factory() as db:
            assert db.query(ChatMatrixEventMap).filter_by(local_message_id=sid).one().redacted
    asyncio.run(scenario())


@pytest.mark.parametrize("host",["http://matrix.example.com","https://matrix.example.com:8448","https://user@matrix.example.com","https://matrix.example.com/path","https://127.0.0.1","https://localhost","https://metadata.internal"])
def test_reject_homeserver_variants(host):
    with pytest.raises(ValueError):mx.homeserver_origin(host)


@pytest.mark.parametrize("ip",["127.0.0.1","192.168.1.1","169.254.169.254","198.18.1.1","::1","::ffff:127.0.0.1","2002:7f00:1::","224.1.1.1"])
def test_reject_nonpublic_destinations(ip):
    assert not mx.public_ip(ip)


def test_block_redirect_dns_and_encrypted_room(factory):
    async def scenario():
        calls=[]
        async def private(_):return ["127.0.0.1"]
        async def good(_):return ["93.184.216.34"]
        async def redirect(req):calls.append(req.url.host);return httpx.Response(302,headers={"Location":"https://169.254.169.254"})
        async with mx.MatrixClient(ORIGIN,"mock-test-token",transport=httpx.MockTransport(redirect),resolver=private) as client:
            with pytest.raises(mx.MatrixError,match="dns_not_public"):await client.whoami()
        assert not calls
        async with mx.MatrixClient(ORIGIN,"mock-test-token",transport=httpx.MockTransport(redirect),resolver=good) as client:
            with pytest.raises(mx.MatrixError,match="redirect_refused"):await client.whoami()
        assert calls==["93.184.216.34"]
        server=Homeserver();server.join_rule="invite"
        with factory() as db:
            configure_bridge(db);row=message(db,True);assert mx.enqueue_local_message(db,row);db.commit()
        await server.tick(factory);assert not server.sends and not any(p.endswith("/sync") for p in server.requests)
        server.join_rule="public";server.encrypted=True
        await server.tick(factory);assert not server.sends and not any(p.endswith("/sync") for p in server.requests)
        with factory() as db:
            assert not mx.public_status(db,1)["connected"]
            assert mx.state_summary(db)["last_error"]=="room_not_public_joined_or_encrypted"
            mx.configure(db,enabled=False,homeserver=ORIGIN,bot_user_id=BOT,room_mappings=[])
            assert db.query(ChatMatrixOutbox).one().state=="cancelled"
    asyncio.run(scenario())


def test_public_and_admin_route_boundary_and_no_secret_echo(factory):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from app.api.v1 import chat_matrix as api
    from app.api.deps import get_db,get_current_active_superuser
    app=FastAPI();app.include_router(api.public_router);app.include_router(api.router,prefix="/api/v1")
    def db_dep():
        with factory() as db:yield db
    app.dependency_overrides[get_db]=db_dep
    payload={"enabled":True,"homeserver":ORIGIN,"bot_user_id":BOT,"room_mappings":[{"room_id":1,"matrix_room_id":ROOM}]}
    with TestClient(app) as client:
        assert client.get("/api/v1/chat/admin/matrix").status_code==401
        assert client.put("/api/v1/chat/admin/matrix",json=payload).status_code==401
        assert client.get("/public/chat/matrix/public-status?room_id=1").json()=={"enabled":False,"connected":False,"connection_state":"disabled"}
        app.dependency_overrides[get_current_active_superuser]=lambda:object()
        rejected=client.put("/api/v1/chat/admin/matrix",json={**payload,"access_token":"do-not-echo-secret"})
        assert rejected.status_code==400 and "do-not-echo-secret" not in rejected.text
        ok=client.put("/api/v1/chat/admin/matrix",json=payload)
        assert ok.status_code==200 and ok.json()["enabled"]
        assert "mock-test-token" not in ok.text
        status=client.get("/public/chat/matrix/public-status?room_id=1").json()
        assert status["enabled"] and set(status)=={"enabled","connected","connection_state"}
        assert not client.get("/public/chat/matrix/public-status?room_id=2").json()["enabled"]


def test_core_post_message_to_matrix_outbox_and_real_serializer_broadcast(factory,monkeypatch):
    from app.services import chat_service as core
    from app.schemas.chat import ChatMessageCreate
    async def scenario():
        server=Homeserver();frames=[]
        async def broadcast(room,event):frames.append((room,event))
        monkeypatch.setattr(core.chat_hub,"broadcast",broadcast)
        monkeypatch.setattr(core,"rate_limit",lambda *a,**kw:None)
        with factory() as db:
            configure_bridge(db)
            assert db.get(ChatSettings,1).matrix_enabled is False  # legacy switch must not gate Matrix
            who=db.get(ChatIdentity,1);room=db.get(ChatRoom,1)
            shared,created=core.post_message(db,who,room,ChatMessageCreate(client_id=uuid4(),text="through core",bridge_opt_in=True))
            assert created and shared["bridge_queued"]
            mid=shared["id"]
            assert db.query(ChatMatrixOutbox).filter_by(local_message_id=mid,kind="send").count()==1
        await server.tick(factory,mx.notify_events)
        assert server.sends and server.sends[0][1]["body"].endswith("through core")
        server.timeline=[event("$live",body="incoming via real core serializer")]
        await server.tick(factory,mx.notify_events)
        assert frames and frames[-1][1]["message"]["source"]=="matrix"
        assert frames[-1][1]["message"]["author"]["role"]=="matrix" and frames[-1][1]["message"]["text"]=="incoming via real core serializer"
        with factory() as db:
            who=db.get(ChatIdentity,1);room=db.get(ChatRoom,1)
            result,changed=core.retract_message(db,who,room,mid)
            assert changed and result["bridge_redaction_queued"]
        await server.tick(factory,mx.notify_events)
        assert server.redactions
        # Global readonly forbids remote new writes; global private read pauses bridge.
        with factory() as db:
            settings=db.get(ChatSettings,1);settings.allow_guest_write=False;db.commit()
        server.timeline=[event("$while-readonly")];await server.tick(factory,mx.notify_events)
        with factory() as db:
            assert db.query(ChatMessage).filter_by(source="matrix").count()==1
            db.get(ChatSettings,1).allow_guest_read=False;db.commit()
            assert not mx.public_status(db,1)["enabled"]
        previous=len(server.requests);await server.tick(factory,mx.notify_events);assert len(server.requests)==previous
    asyncio.run(scenario())


def test_verified_existing_account_encrypted_device_and_real_sender(factory,monkeypatch):
    from cryptography.fernet import Fernet
    from app.services import chat_matrix_identity as accounts
    from app.models.chat_matrix import ChatMatrixAccount
    monkeypatch.setenv("CHAT_MATRIX_ACCOUNT_KEY",Fernet.generate_key().decode())
    async def scenario():
        server=Homeserver();private_calls=[];actual="@my-account:example.com";device_token="fixture-device-secret"
        async def resolve(_):return ["93.184.216.34"]
        async def personal_handler(req):
            path=req.url.path;private_calls.append((path,req.headers.get("authorization")))
            assert req.url.host=="93.184.216.34" and req.headers["host"]==HOST
            if path.endswith("/login"):
                assert "authorization" not in req.headers
                body=json.loads(req.content);assert body["identifier"]["user"]==actual and body["password"]=="fixture-password"
                return httpx.Response(200,json={"access_token":device_token,"user_id":actual,"device_id":"BLOG-MOCK"})
            assert req.headers["authorization"]=="Bearer "+device_token
            if path.endswith("/whoami"):return httpx.Response(200,json={"user_id":actual})
            if path.endswith("/joined_rooms"):return httpx.Response(200,json={"joined_rooms":[ROOM]})
            if path.endswith("/state/m.room.encryption"):return httpx.Response(404,json={"errcode":"M_NOT_FOUND"})
            if path.endswith("/state/m.room.join_rules"):return httpx.Response(200,json={"join_rule":"public"})
            if "/send/m.room.message/" in path:
                body=json.loads(req.content);assert body["body"]=="local plain text" and "org.eysnter.chat.txn" in body
                return httpx.Response(200,json={"event_id":"$personal-send"})
            if "/send/m.reaction/" in path:
                assert json.loads(req.content)["m.relates_to"]["key"]=="👍"
                return httpx.Response(200,json={"event_id":"$personal-react"})
            if "/redact/" in path:return httpx.Response(200,json={"event_id":"$personal-redact"})
            if path.endswith("/logout"):return httpx.Response(200,json={})
            pytest.fail(path)
        def maker(origin,token,**kwargs):
            if token=="mock-test-token":return server.client(origin,token)
            return mx.MatrixClient(origin,token,transport=httpx.MockTransport(personal_handler),resolver=resolve,**kwargs)
        with factory() as db:
            configure_bridge(db);who=db.get(ChatIdentity,1)
            assert accounts.account_status(db,who)["state"]=="ready"
            result=await accounts.connect_account(db,who,actual,"fixture-password",client_factory=maker)
            assert result["state"]=="connected" and result["matrix_id"]==actual and device_token not in str(result)
            account=db.query(ChatMatrixAccount).one();assert device_token not in account.token_ciphertext and "fixture-password" not in account.token_ciphertext
            assert accounts.account_token(account)==device_token
            row=message(db,True);assert mx.enqueue_local_message(db,row);db.commit();mid=row.id
        async def notify(*a):pass
        await mx.poll_once(factory,client_factory=maker,notify=notify)
        assert not server.sends and any("/send/" in path and auth=="Bearer "+device_token for path,auth in private_calls)
        with factory() as db:
            event=db.query(ChatMatrixEventMap).filter_by(local_message_id=mid).one();assert event.sender_user_id==actual
            who=db.get(ChatIdentity,1);msg=db.get(ChatMessage,mid);db.add(ChatReaction(message_id=mid,identity_id=who.id,emoji="👍"));db.flush()
            assert mx.enqueue_local_reaction(db,msg,who,"👍",True);db.flush();assert mx.enqueue_local_reaction(db,msg,who,"👍",True);db.commit()
        await mx.poll_once(factory,client_factory=maker,notify=notify)
        assert sum("/send/m.reaction/" in path for path,auth in private_calls)==1
        with factory() as db:
            who=db.get(ChatIdentity,1);msg=db.get(ChatMessage,mid);db.query(ChatReaction).filter_by(message_id=mid,identity_id=who.id,emoji="👍").delete();db.flush();assert mx.enqueue_local_reaction(db,msg,who,"👍",False);db.commit()
        await mx.poll_once(factory,client_factory=maker,notify=notify)
        assert any("/redact/" in path and "$personal-react" in path for path,auth in private_calls)
        with factory() as db:
            out=await accounts.disconnect_account(db,db.get(ChatIdentity,1),client_factory=maker)
            assert out["state"]=="disconnected" and not db.query(ChatMatrixAccount).one().token_ciphertext
        assert any(path.endswith("/logout") for path,auth in private_calls)
    asyncio.run(scenario())


def test_trusted_relay_stable_actor_source_and_no_spoof(factory):
    from app.services import chat_matrix_identity as accounts
    with factory() as db:
        relay="@bridge:partner.example.com"
        mx.configure(db,enabled=True,homeserver=ORIGIN,bot_user_id=BOT,room_mappings=[{"room_id":1,"matrix_room_id":ROOM}],site_origin="https://myblog.example.com",trusted_relays=[{"sender":relay,"site":"https://partner.example.com","site_name":"Partner"}])
        state=mx.get_state(db)
        def payload(actor,name):return {"body":"[ID:forged];[URL:https://evil.example.com/x]\\nraw","org.tea-room.bridge":{"version":1,"site":"https://evil.example.com","actor":{"id":actor,"nick":name},"text":"original"}}
        one=accounts.relay_info(state,relay,payload("a","Same"));two=accounts.relay_info(state,relay,payload("b","Same"));rename=accounts.relay_info(state,relay,payload("a","Renamed"))
        assert one["key"]!=two["key"] and one["key"]==rename["key"] and rename["site"]=="https://partner.example.com" and rename["body"]=="original"
        i1,_=accounts.external_actor(db,state,relay,one);i2,_=accounts.external_actor(db,state,relay,two);i3,_=accounts.external_actor(db,state,relay,rename)
        assert i1.id!=i2.id and i1.id==i3.id and i3.nickname=="Renamed"
        spoof=accounts.relay_info(state,REMOTE,payload("a","FakeAdmin"));assert not spoof["trusted"] and spoof["site"] is None and spoof["body"].startswith("[ID:forged]")
        who=db.get(ChatIdentity,1);out1=accounts.shared_content(state,who,"hello");who.nickname="New Name";out2=accounts.shared_content(state,who,"hello")
        assert out1["org.tea-room.bridge"]["actor"]["id"]==out2["org.tea-room.bridge"]["actor"]["id"] and out2["org.tea-room.bridge"]["actor"]["nick"]=="New Name"


def test_matrix_standard_reply_edit_reaction_and_authenticated_media(factory,monkeypatch,tmp_path):
    import io
    from PIL import Image
    monkeypatch.setenv("BLOG_CHAT_UPLOAD_DIR",str(tmp_path))
    image=io.BytesIO();Image.new("RGB",(8,8),(1,2,3)).save(image,"PNG")
    class MediaServer(Homeserver):
        async def __call__(self,req):
            if "/media/download/" in req.url.path:
                assert req.url.host=="93.184.216.34" and req.headers["authorization"]=="Bearer mock-test-token"
                return httpx.Response(200,content=image.getvalue(),headers={"content-type":"image/png"})
            return await super().__call__(req)
    async def scenario():
        server=MediaServer();frames=[]
        async def notify(db,items):frames.extend(items)
        with factory() as db:configure_bridge(db)
        await server.tick(factory,notify)
        server.timeline=[event("$target",body="before"),event("$reply",body="> quote\\n\\nreply",**{"m.relates_to":{"m.in_reply_to":{"event_id":"$target"}}}),event("$badedit",sender="@spoof:example.com",body="fake",**{"m.relates_to":{"rel_type":"m.replace","event_id":"$target"},"m.new_content":{"body":"forged","msgtype":"m.text"}}),event("$edit-good",body="* after",**{"m.relates_to":{"rel_type":"m.replace","event_id":"$target"},"m.new_content":{"body":"after","msgtype":"m.text"}}),{"type":"m.reaction","event_id":"$react","sender":REMOTE,"content":{"m.relates_to":{"rel_type":"m.annotation","event_id":"$target","key":"👍"}}},event("$image",body="image caption",msgtype="m.image",url="mxc://example.com/abc",info={"size":len(image.getvalue()),"mimetype":"image/png"})]
        await server.tick(factory,notify)
        with factory() as db:
            target=db.query(ChatMatrixEventMap).filter_by(matrix_event_id="$target").one();row=db.get(ChatMessage,target.local_message_id)
            assert row.text=="after" and row.edited_at is not None
            reply=db.query(ChatMatrixEventMap).filter_by(matrix_event_id="$reply").one();assert db.get(ChatMessage,reply.local_message_id).reply_to_id==row.id
            assert db.query(ChatReaction).filter_by(message_id=row.id,emoji="👍").count()==1
            pic=db.query(ChatMatrixEventMap).filter_by(matrix_event_id="$image").one();picrow=db.get(ChatMessage,pic.local_message_id)
            assert picrow.attachment_id and db.get(ChatAttachment,picrow.attachment_id).mime=="image/webp"
            assert any(item[-1]=="edit" for item in frames) and any(item[-1]=="reaction" for item in frames)
        server.timeline=[{"type":"m.room.redaction","event_id":"$unreact","sender":REMOTE,"content":{"redacts":"$react"}}]
        await server.tick(factory,notify)
        with factory() as db:assert db.query(ChatReaction).count()==0
    asyncio.run(scenario())


def test_incremental_gap_recovery_never_reads_initial_history(factory):
    class GapServer(Homeserver):
        async def __call__(self,req):
            if req.url.path.endswith("/messages"):
                assert req.url.params["from"]=="prev" and req.url.params["to"]=="1" and req.url.params["dir"]=="b"
                self.requests.append(req.url.path)
                return httpx.Response(200,json={"chunk":[event("$recovered",body="missed while offline")],"end":"1"})
            result=await super().__call__(req)
            if req.url.path.endswith("/sync") and self.counter==2:
                body=result.json();body["rooms"]["join"][ROOM]["timeline"].update(limited=True,prev_batch="prev");return httpx.Response(200,json=body)
            return result
    async def scenario():
        server=GapServer()
        with factory() as db:configure_bridge(db)
        server.timeline=[event("$old")];await server.tick(factory)
        assert not any(path.endswith("/messages") for path in server.requests)
        server.timeline=[event("$new")];await server.tick(factory)
        with factory() as db:
            assert {r.matrix_event_id for r in db.query(ChatMatrixEventMap).all()}=={"$recovered","$new"}
            assert mx.get_state(db).sync_token=="2"
    asyncio.run(scenario())


def test_outbound_multiple_images_real_upload_and_text_edit(factory,monkeypatch,tmp_path):
    import io
    from PIL import Image
    from app.services import chat_service as core
    from app.schemas.chat import ChatMessageCreate
    from app.models.chat_matrix import ChatMatrixRelation
    monkeypatch.setenv("BLOG_CHAT_UPLOAD_DIR",str(tmp_path));monkeypatch.setattr(core,"rate_limit",lambda *a,**kw:None)
    raw=io.BytesIO();Image.new("RGB",(8,8),(2,3,4)).save(raw,"PNG")
    class OutMedia(Homeserver):
        def __init__(self):super().__init__();self.uploads=[];self.out=[]
        async def __call__(self,req):
            path=req.url.path
            if path.endswith("/upload"):
                assert req.headers["authorization"]=="Bearer mock-test-token" and req.headers["content-type"]=="image/webp"
                assert req.content[:4]==b"RIFF"
                self.uploads.append(req.content);return httpx.Response(200,json={"content_uri":f"mxc://example.com/id{len(self.uploads)}"})
            if "/send/" in path:
                self.out.append(json.loads(req.content));return httpx.Response(200,json={"event_id":f"$sent{len(self.out)}"})
            return await super().__call__(req)
    async def scenario():
        server=OutMedia()
        with factory() as db:
            configure_bridge(db);who=db.get(ChatIdentity,1);room=db.get(ChatRoom,1)
            ids=[core.store_attachment(db,who,room,raw.getvalue(),"fixture.png","image")["id"] for _ in range(2)]
            sent,_=core.post_message(db,who,room,ChatMessageCreate(client_id=uuid4(),text="two photos",attachment_ids=ids,bridge_opt_in=True));assert sent["bridge_queued"]
            text,_=core.post_message(db,who,room,ChatMessageCreate(client_id=uuid4(),text="before edit",bridge_opt_in=True));mid=text["id"]
        await server.tick(factory)
        assert len(server.uploads)==2 and sum(item.get("msgtype")=="m.image" for item in server.out)==2
        with factory() as db:
            assert db.query(ChatMatrixRelation).filter_by(kind="media_out").count()==1
            message=db.get(ChatMessage,mid);message.text="after edit";message.edited_at=datetime.utcnow();assert mx.enqueue_local_edit(db,message);db.commit()
        await server.tick(factory)
        replacement=server.out[-1];assert replacement["m.relates_to"]["rel_type"]=="m.replace" and replacement["m.new_content"]["body"].endswith("after edit")
    asyncio.run(scenario())
