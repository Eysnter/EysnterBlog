"""Isolated SQLite fixtures, mocked probes: no actual network or database access."""
import asyncio
from datetime import datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session
from app.models.link import Link, FriendClick, FriendHealthSample
from app.services import friend_health as health
from app.services.friend_circle import ensure_friend_schema
from app.schemas.link import LinkCreate, FriendClickInput
from pydantic import ValidationError

@pytest.fixture
def db():
    engine=create_engine("sqlite://")
    Link.__table__.create(engine)
    ensure_friend_schema(engine)
    with Session(engine) as session:
        yield session
    engine.dispose()

def test_schema_idempotent_and_preserves_legacy_existing_links():
    engine=create_engine("sqlite://")
    # Snapshot schema omits only new nullable enhancement columns.
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE links (id INTEGER PRIMARY KEY, name VARCHAR(100), url VARCHAR(500), rss_url VARCHAR(500), is_recommended INTEGER, is_mutual INTEGER, rss_status VARCHAR(30), rss_error VARCHAR(300), rss_feed_url VARCHAR(500), last_article_at DATETIME, last_rss_sync_at DATETIME)"))
        conn.execute(text("INSERT INTO links(id,name,url,is_recommended) VALUES(1,'legacy','https://example.com',1)"))
    ensure_friend_schema(engine)
    ensure_friend_schema(engine)
    cols={c["name"] for c in inspect(engine).get_columns("links")}
    assert {"recommendation_tier","recommendation_reason","visibility_status","unavailable_since"}<=cols
    with engine.connect() as conn:
        assert conn.execute(text("SELECT name,is_recommended,recommendation_tier FROM links")).one()==("legacy",1,None)
    assert {"friend_clicks","friend_health_samples"}<=set(inspect(engine).get_table_names())

@pytest.mark.parametrize("ip",["127.0.0.1","169.254.169.254","10.0.1.2","100.64.0.1","198.18.0.1","::1","::ffff:127.0.0.1","fc00::1","224.0.0.1"])
def test_nonpublic_addresses(ip):
    assert not health._is_public_ip(ip)

@pytest.mark.parametrize("url",["file:///etc/passwd","http://user@public.example","http://127.0.0.1/","https://example.com:22","https://host.local/","http://[::ffff:127.0.0.1]/"])
def test_unsafe_url(url):
    with pytest.raises(ValueError):health._url_parts(url)

def test_redirect_to_private_host_is_rejected(monkeypatch):
    calls=[]
    async def fake(url,method):
        calls.append(url);health._url_parts(url)
        return (302,{"location":"http://127.0.0.1/private"})
    monkeypatch.setattr(health,"_request_headers",fake)
    assert asyncio.run(health._probe_one("https://example.com"))["status"]=="blocked"
    assert len(calls)==2

def test_probe_connection_pins_validated_ip(monkeypatch):
    called=[]
    async def resolve(host,port):return ["93.184.216.34"]
    class Reader:
        async def readuntil(self,marker):return b"HTTP/1.1 200 OK\r\nX-Test: example\r\n\r\n"
    class Writer:
        def write(self,raw):assert b"Host: example.com" in raw
        async def drain(self):pass
        def close(self):pass
    async def connect(host,port,**kw):
        called.append((host,port,kw["server_hostname"],kw["ssl"].check_hostname))
        return Reader(),Writer()
    monkeypatch.setattr(health,"_resolve_public_ips",resolve)
    monkeypatch.setattr(asyncio,"open_connection",connect)
    result=asyncio.run(health._probe_one("https://example.com/"))
    assert result["status"]=="online"
    assert called==[("93.184.216.34",443,"example.com",True)]

def test_failure_threshold_and_recovery(db):
    row=FriendHealthSample(link_id=1,site_url="https://example.com",checked_at=datetime.utcnow())
    for i in range(2):
        health._record_probe(row,{"status":"failed","latency_ms":None,"http_status":None},datetime.utcnow())
        assert row.status=="unknown"
    health._record_probe(row,{"status":"failed","latency_ms":None,"http_status":None},datetime.utcnow())
    assert row.status=="offline"
    health._record_probe(row,{"status":"restricted","latency_ms":43,"http_status":403},datetime.utcnow())
    assert row.status=="restricted" and row.consecutive_failures==0

def test_click_idempotency_owner_totals_and_unavailable(db):
    link=Link(name="test",url="https://example.com",is_active=True)
    db.add(link);db.commit()
    lid=link.id;evt=str(uuid4())
    assert health.record_click(db,lid,evt,owner=False,bucket="visitor")
    assert health.record_click(db,lid,evt,owner=False,bucket="visitor")
    assert health.record_click(db,lid,str(uuid4()),owner=True,bucket="owner")
    assert health.click_totals(db)[lid]=={"visitor_clicks":1,"owner_clicks":1}
    assert not health.record_click(db,999,str(uuid4()),owner=False,bucket="visitor")
    link.visibility_status="temporarily_unavailable";db.commit()
    assert not health.record_click(db,lid,str(uuid4()),owner=False,bucket="visitor")

def test_snapshot_expires_and_url_change_invalidates(db):
    link=Link(name="test",url="https://example.com",is_active=True);db.add(link);db.commit()
    db.add(FriendHealthSample(link_id=link.id,site_url=link.url,checked_at=datetime.utcnow()-timedelta(days=2),status="online",latency_ms=8));db.commit()
    assert health.snapshot_for(db)["items"][str(link.id)]["status"]=="unknown"
    link.url="https://example.org";db.commit()
    assert health.snapshot_for(db)["items"]=={}

def test_recommendation_and_public_role_data():
    assert LinkCreate(name="friend",url="https://example.com",recommendation_tier="animated",recommendation_reason=" hi ").recommendation_reason=="hi"
    with pytest.raises(ValidationError):LinkCreate(name="friend",url="https://example.com",recommendation_tier="bad")
    assert not hasattr(FriendClickInput(link_id=1,event_id=uuid4(),owner=True),"owner")


def test_malformed_http_status_does_not_abort_poll(monkeypatch):
    async def resolve(host,port):return ["93.184.216.34"]
    class Reader:
        async def readuntil(self,marker):return b"garbage\r\n\r\n"
    class Writer:
        def write(self,raw):pass
        async def drain(self):pass
        def close(self):pass
    async def connect(*args,**kwargs):return Reader(),Writer()
    monkeypatch.setattr(health,"_resolve_public_ips",resolve)
    monkeypatch.setattr(asyncio,"open_connection",connect)
    assert asyncio.run(health._probe_one("https://example.com"))["status"]=="failed"


def test_safe_rss_uses_pinned_ip_and_blocks_redirect(monkeypatch):
    import httpx
    requests=[]
    async def resolve(host,port):return ["93.184.216.34"]
    async def mock(request):
        requests.append(request)
        assert request.url.host=="93.184.216.34"
        assert request.headers["host"]=="example.com"
        assert request.extensions["sni_hostname"]=="example.com"
        return httpx.Response(302,headers={"location":"http://127.0.0.1/rss.xml"})
    monkeypatch.setattr(health,"_resolve_public_ips",resolve)
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(mock),verify=True,trust_env=False) as client:
            return await health.safe_public_text(client,"https://example.com/rss.xml",1024,2)
    assert asyncio.run(run())==(0,"","")
    assert len(requests)==1


@pytest.mark.parametrize("encoding,result",[("identity",(200,"application/xml","<rss/>")),("gzip",(0,"",""))])
def test_safe_rss_bounded_identity_payload(monkeypatch,encoding,result):
    import httpx
    async def resolve(host,port):return ["93.184.216.34"]
    async def mock(request):
        return httpx.Response(200,headers={"content-type":"application/xml","content-encoding":encoding},stream=httpx.ByteStream(b"<rss/>"))
    monkeypatch.setattr(health,"_resolve_public_ips",resolve)
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(mock),verify=True,trust_env=False) as client:
            return await health.safe_public_text(client,"https://example.com/rss.xml",1024,2)
    assert asyncio.run(run())==result


def test_dns_answers_must_all_be_global(monkeypatch):
    async def exercise():
        loop=asyncio.get_running_loop()
        async def mixed(*a,**kw):return [(2,1,6,"",("93.184.216.34",443)),(2,1,6,"",("127.0.0.1",443))]
        monkeypatch.setattr(loop,"getaddrinfo",mixed)
        with pytest.raises(ValueError):await health._resolve_public_ips("example.com",443)
    asyncio.run(exercise())


def test_alembic_upgrade_compatible_with_local_ensure_schema(db):
    import importlib.util
    from pathlib import Path
    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    path=Path(__file__).resolve().parents[1]/"alembic"/"versions"/"f1026ab2c9d1_friend_enrichment.py"
    spec=importlib.util.spec_from_file_location("friend_migration_fixture",path)
    migration=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine=db.get_bind()
    with engine.begin() as conn:
        with Operations.context(MigrationContext.configure(conn)):
            migration.upgrade()
            migration.upgrade()
    assert {"friend_clicks","friend_health_samples"}<=set(inspect(engine).get_table_names())

def test_fake_ip_is_blocked_not_offline(monkeypatch):
    async def resolve(host,port):
        raise health.UnsafeProbeTarget("non-public DNS")
    monkeypatch.setattr(health,"_resolve_public_ips",resolve)
    result=asyncio.run(health._probe_one("https://example.com"))
    assert result["status"]=="blocked"
    row=FriendHealthSample(link_id=1,site_url="https://example.com",checked_at=datetime.utcnow())
    for i in range(5):
        health._record_probe(row,result,datetime.utcnow())
    assert row.status=="blocked" and row.consecutive_failures==0
