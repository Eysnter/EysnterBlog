"""Offline SQLite regression: RSS failures never erase the last good cache."""
import asyncio
from datetime import datetime
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
import pytest
from app.models.link import Link, FriendCircleArticle
from app.models.site_config import SiteConfig
from app.services import friend_circle as circle

OLD = datetime(2025, 1, 1)
NEW = datetime(2026, 1, 1)

@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    for table in (Link.__table__, FriendCircleArticle.__table__, SiteConfig.__table__):
        table.create(engine)
    with Session(engine) as session:
        yield session
    engine.dispose()


def add_link(db, n, *, active=True, url=None):
    row=Link(name=n,url=url or f"https://{n}.example.com",is_active=active)
    db.add(row); db.flush(); return row.id


def cached(db, lid, name, path, *, own=False):
    row=FriendCircleArticle(link_id=lid,friend_name=name,friend_url="/" if own else f"https://{name}.example.com",title=path,article_url=path,summary="preserve me",published_at=OLD,is_own_site=own,is_recommended=False,fetched_at=OLD)
    db.add(row);db.flush();return row.id


def article(url):
    return {"article_url":url,"title":"new","summary":"new data","published_at":NEW}


def result(lid,status,items):
    return {"link_id":lid,"status":status,"error":None if status=="ok" else "failed","feed_url":None,"articles":items}


def test_sync_keeps_failed_empty_blocked_sources_and_own_on_failure(db,monkeypatch):
    good=add_link(db,"good"); bad=add_link(db,"bad"); empty=add_link(db,"empty"); timeout=add_link(db,"timeout"); blocked=add_link(db,"blocked",url="http://127.0.0.1/"); disabled=add_link(db,"disabled",active=False)
    good_old=cached(db,good,"good","https://good.example.com/old")
    bad_old=cached(db,bad,"bad","https://bad.example.com/old")
    empty_old=cached(db,empty,"empty","https://empty.example.com/old")
    timeout_old=cached(db,timeout,"timeout","https://timeout.example.com/old")
    blocked_old=cached(db,blocked,"blocked","https://blocked.example.com/old")
    own_old=cached(db,None,"own","/posts/old/",own=True)
    cached(db,disabled,"disabled","https://disabled.example.com/old")
    cached(db,999,"deleted","https://deleted.example.com/old")
    db.commit()
    async def fake(snap,semaphore,client):
        lid=snap["id"]
        if lid==good:return result(lid,"ok",[article("https://good.example.com/new"),article("https://bad.example.com/old"),article("https://good.example.com/new")])
        if lid==bad:return result(lid,"error",[])
        if lid==empty:return result(lid,"ok",[])
        if lid==timeout:raise TimeoutError("remote failure")
        pytest.fail(f"Unexpected fetch {lid}")
    def own_failure(*a,**kw):
        yield {"slug":"partial","title":"partial"}
        raise RuntimeError("own read failed")
    monkeypatch.setattr(circle,"_fetch_single_friend_feed",fake)
    monkeypatch.setattr(circle,"published",own_failure)
    monkeypatch.setattr(circle,"is_safe_public_url",lambda url,*a,**kw:not url.startswith("http://127."))
    summary=asyncio.run(circle.sync_friend_circle(db))
    rows={r.article_url:r for r in db.query(FriendCircleArticle).all()}
    assert len(rows)==6 and db.query(FriendCircleArticle).count()==6
    assert "https://good.example.com/old" not in rows
    assert "https://good.example.com/new" in rows
    assert rows["https://bad.example.com/old"].id==bad_old
    assert rows["https://empty.example.com/old"].id==empty_old
    assert rows["https://timeout.example.com/old"].id==timeout_old
    assert rows["https://blocked.example.com/old"].id==blocked_old
    assert rows["/posts/old/"].id==own_old
    assert rows["https://bad.example.com/old"].fetched_at==OLD
    assert rows["https://bad.example.com/old"].summary=="preserve me"
    assert summary["own_articles"]==1 and summary["total_articles"]==6
    assert summary["failed_friends"]==4 and summary["subscribed_friends"]==5
    assert db.get(Link,bad).rss_status=="error"


def test_sync_successful_own_replacement_and_repeat_failure_retains(db,monkeypatch):
    lid=add_link(db,"friend")
    cached(db,lid,"friend","https://friend.example.com/old")
    cached(db,None,"own","/posts/old/",own=True)
    db.commit()
    async def fake(snap,semaphore,client):return result(lid,"error",[])
    monkeypatch.setattr(circle,"_fetch_single_friend_feed",fake)
    monkeypatch.setattr(circle,"is_safe_public_url",lambda *a,**kw:True)
    monkeypatch.setattr(circle,"published",lambda *a,**kw:[{"slug":"new","title":"new","published":"2026-01-01"}])
    first=asyncio.run(circle.sync_friend_circle(db))
    second=asyncio.run(circle.sync_friend_circle(db))
    assert {r.article_url for r in db.query(FriendCircleArticle).all()}=={"/posts/new/","https://friend.example.com/old"}
    assert first["total_articles"]==second["total_articles"]==2
    monkeypatch.setattr(circle,"published",lambda *a,**kw:[])
    assert asyncio.run(circle.sync_friend_circle(db))["own_articles"]==0
    assert [r.article_url for r in db.query(FriendCircleArticle).all()]==["https://friend.example.com/old"]


def test_public_read_hides_inactive_and_deleted_cached_articles_before_sync(db,monkeypatch):
    aid=add_link(db,"valid"); did=add_link(db,"disabled",active=False)
    cached(db,aid,"valid","https://valid.example.com/article")
    cached(db,did,"disabled","https://disabled.example.com/article")
    cached(db,999,"deleted","https://deleted.example.com/article")
    db.commit()
    monkeypatch.setattr(circle,"_rewrite_public_avatar",lambda *a:"")
    public=circle.get_friend_circle_data(db)
    assert [r["article_url"] for r in public["articles"]]==["https://valid.example.com/article"]
    assert public["stats"]["total_articles"]==1
    assert db.query(FriendCircleArticle).count()==3  # read itself never modifies storage
