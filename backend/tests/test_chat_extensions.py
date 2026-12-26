"""Core extension regression. All media is synthetic data; SQLite only."""
from io import BytesIO
from uuid import uuid4
from datetime import timedelta
import wave
import pytest
from sqlalchemy import create_engine,inspect,text
from sqlalchemy.orm import Session
from PIL import Image
from tests.test_chat_core import fixture,login,headers,url,send,ORIGIN
from app.models.chat import ChatMessage,ChatRoom
from app.services.chat_extensions import ensure_chat_extension_schema
from app.services.chat_media import validate_media,MediaError
from app.services.chat_service import utcnow

def uploaded(c,s,data,name,kind):
    r=c.post(url("/attachments"),headers=headers(s),files={"file":(name,data,"application/octet-stream")},data={"room_id":"1","kind":kind})
    assert r.status_code==200,r.text
    return r.json()

def png():
    f=BytesIO();Image.new("RGBA",(18,9),(45,76,118,255)).save(f,"PNG");return f.getvalue()

def test_additive_migration_preserves_old_rows():
    engine=create_engine("sqlite://")
    with engine.begin() as c:
        for table in ("chat_rooms","chat_identities"):
            c.execute(text(f"CREATE TABLE {table} (id INTEGER PRIMARY KEY)"))
        c.execute(text("CREATE TABLE chat_messages (id INTEGER PRIMARY KEY,text TEXT,attachment_id INTEGER)"))
        c.execute(text("CREATE TABLE chat_attachments (id INTEGER PRIMARY KEY,storage_key VARCHAR(64))"))
        c.execute(text("INSERT INTO chat_messages VALUES(5,'legacy body',7)"))
        c.execute(text("INSERT INTO chat_attachments VALUES(7,'old.webp')"))
    ensure_chat_extension_schema(engine);ensure_chat_extension_schema(engine)
    with engine.connect() as c:
        assert c.execute(text("SELECT text,attachment_id,format,thread_root_id,edited_at FROM chat_messages WHERE id=5")).one()==("legacy body",7,"plain",None,None)
        assert c.execute(text("SELECT kind,storage_key FROM chat_attachments WHERE id=7")).one()==("image","old.webp")
    assert "chat_poll_votes" in inspect(engine).get_table_names()
    engine.dispose()

def test_multiple_images_are_linked_compatible_and_permission_gated(fixture):
    c,e=fixture;u=login(c);v=login(c,"Another")
    a=uploaded(c,u,png(),"first.png","image");b=uploaded(c,u,png(),"second.png","sticker")
    assert a["kind"]=="image" and b["kind"]=="sticker"
    with Session(e) as db:
        assert db.query(ChatMessage).count()==0
    assert c.get(url(f"/attachments/{b['id']}"),headers=headers(v)).status_code==404
    m,_=send(c,u,"",attachment_ids=[a["id"],b["id"]])
    assert m["attachment"]["id"]==a["id"] and [x["id"] for x in m["attachments"]]==[a["id"],b["id"]]
    assert c.get(url(f"/attachments/{b['id']}")).status_code==200
    assert c.post(url("/rooms/1/messages"),headers=headers(u),json={"client_id":str(uuid4()),"attachment_ids":[b["id"]]}).status_code==409
    assert c.post(url(f"/rooms/1/messages/{m['id']}/retract"),headers=headers(u)).status_code==200
    assert c.get(url(f"/attachments/{b['id']}")).status_code==404

def test_edit_thread_mentions_and_history(fixture):
    c,e=fixture;a=login(c);b=login(c,"Thread user")
    root,_=send(c,a,"root")
    user_msg,_=send(c,b,"hello")
    reply,_=send(c,b,"reply",thread_root_id=root["id"],reply_to_id=root["id"],format="markdown",mention_ids=[a["identity"]["id"]])
    route=url(f"/rooms/1/messages/{reply['id']}/edit")
    assert c.post(route,headers=headers(a),json={"text":"other edit"}).status_code==403
    edit=c.post(route,headers=headers(b),json={"text":"edited **text**","format":"markdown","mention_ids":[a["identity"]["id"]]}).json()
    assert edit["edited_at"] and edit["text"]=="edited **text**" and edit["format"]=="markdown"
    thread=c.get(url(f"/rooms/1/messages/{root['id']}/thread")).json()
    assert thread["root"]["thread_reply_count"]==1 and len(thread["items"])==1
    assert thread["items"][0]["id"]==reply["id"] and thread["items"][0]["thread_root_id"]==root["id"]
    mention=c.get(url("/rooms/1/mentions"),headers=headers(a)).json()
    assert [m["id"] for m in mention["items"]]==[reply["id"]]
    assert c.get(url("/rooms/1/mentions"),headers=headers(b)).json()["items"]==[]
    assert c.post(url("/rooms/1/messages"),headers=headers(a),json={"client_id":str(uuid4()),"text":"nested","thread_root_id":reply["id"]}).status_code==422
    with Session(e) as db:
        row=db.get(ChatMessage,reply["id"]);row.created_at=utcnow()-timedelta(minutes=31);db.commit()
    assert c.post(route,headers=headers(b),json={"text":"late"}).status_code==409

def test_poll_and_read_receipt_and_private_favorites(fixture):
    c,e=fixture;one=login(c);two=login(c,"Reader")
    m,_=send(c,one,"",poll={"question":"Choose","options":["Red","Blue"],"multiple":False})
    mid=m["id"];a,b=[o["id"] for o in m["poll"]["options"]]
    vote=url(f"/rooms/1/messages/{mid}/poll/vote")
    assert c.post(vote,headers=headers(two),json={"option_ids":[a,b]}).status_code==422
    for _ in range(2):
        out=c.post(vote,headers=headers(two),json={"option_ids":[a]}).json()
        assert out["voter_count"]==1 and out["options"][0]["count"]==1 and out["options"][0]["active"]
    close=url(f"/rooms/1/messages/{mid}/poll/close")
    assert c.post(close,headers=headers(two)).status_code==403
    assert c.post(close,headers=headers(one)).json()["closed"]
    assert c.post(vote,headers=headers(two),json={"option_ids":[]}).status_code==409
    newer,_=send(c,one,"new")
    assert c.get(url("/rooms/1/read"),headers=headers(two)).json()["unread_count"]==2
    for ident in (newer["id"],mid):
        receipt=c.post(url("/rooms/1/read"),headers=headers(two),json={"message_id":ident}).json()
        assert receipt["message_id"]==newer["id"]
    assert c.get(url("/rooms/1/read"),headers=headers(two)).json()["unread_count"]==0
    fav=url(f"/rooms/1/messages/{mid}/favorite")
    assert c.post(fav,headers=headers(two),json={"active":True}).json()["active"]
    assert c.get(url("/rooms/1/favorites"),headers=headers(two)).json()["items"][0]["favorite"]
    assert c.get(url("/rooms/1/favorites"),headers=headers(one)).json()["items"]==[]
    assert "favorite" not in c.get(url(f"/rooms/1/messages/{mid}")).json()
    assert c.post(url(f"/rooms/1/messages/{mid}/pin"),headers=headers(one),json={"active":True}).status_code==403

def wav():
    result=BytesIO()
    with wave.open(result,"wb") as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(16000);f.writeframes(bytes(1600*2))
    return result.getvalue()

def test_upload_wav_and_inert_document(fixture):
    c,e=fixture;u=login(c)
    voice=uploaded(c,u,wav(),"voice.wav","audio")
    note=uploaded(c,u,b"ordinary note","note.txt","file")
    assert voice["mime"]=="audio/wav" and voice["duration_ms"]==100
    m,_=send(c,u,"",attachment_ids=[voice["id"],note["id"]])
    audio=c.get(url(f"/attachments/{voice['id']}"));assert audio.headers["content-type"]=="audio/wav" and audio.content.startswith(b"RIFF")
    file=c.get(url(f"/attachments/{note['id']}"));assert "attachment" in file.headers["content-disposition"] and file.content==b"ordinary note"
    assert c.post(url("/attachments"),headers=headers(u),files={"file":("bad.html",b"<script>x</script>","text/html")},data={"room_id":1,"kind":"file"}).status_code==415
    assert c.post(url("/attachments"),headers=headers(u),files={"file":("bad.mp4",b"fake","video/mp4")},data={"room_id":1,"kind":"video"}).status_code==415

def test_media_rejects_invalid_or_active_content():
    with pytest.raises(MediaError):validate_media(b"%PDF-1.4 /OpenAction /JavaScript %EOF","file.pdf","file")
    with pytest.raises(MediaError):validate_media(b"\x00\x01","binary.txt","file")
    with pytest.raises(MediaError):validate_media(b"<svg/>","img.svg","image")
    with pytest.raises(MediaError):validate_media(b"RIFFxxxxWAVE","voice.wav","audio")
