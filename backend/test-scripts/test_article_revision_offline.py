"""Standalone offline revision integration test (no application lifespan or live DB)."""
import os
import tempfile
from datetime import datetime
from unittest.mock import patch

os.environ.update(
    ENV_FILE=".env.test", ENVIRONMENT="development",
    DATABASE_URL="sqlite:///"+tempfile.mktemp(prefix="eysnter-revisions-offline-",suffix=".sqlite").replace("\\","/"),
    MINIO_ENDPOINT="127.0.0.1:19000", MINIO_ACCESS_KEY="test-only-access-key",
    MINIO_SECRET_KEY="test-only-storage-secret", MINIO_BUCKET_NAME="test-only",
    MINIO_SECURE="false", REDIS_URL="redis://127.0.0.1:16379/15",
)

from sqlalchemy import create_engine, event, inspect
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi import FastAPI, Header, HTTPException
from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.api.v1 import md_files
from app.core.database import get_db
from app.models import Base, User, MDFile, MDFileRevision
from app.schemas.md_file import MDFileUpdate
from app.services.md_file import MDFileService
from app.services.md_file_revision import protected_source
from loguru import logger
logger.remove()

engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread":False},
                       poolclass=StaticPool, hide_parameters=True)

@event.listens_for(engine, "connect")
def fk(connection, _record):
    connection.execute("PRAGMA foreign_keys=ON")

Base.metadata.create_all(engine, tables=[User.__table__, MDFile.__table__])
# Installed Alembic package shadows local migration directory: load by path.
import importlib.util
from pathlib import Path
path = Path(__file__).resolve().parents[1] / "alembic/versions/a810d2e4f621_add_md_file_revisions.py"
spec = importlib.util.spec_from_file_location("revision_migration", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
with engine.begin() as conn, Operations.context(MigrationContext.configure(conn)):
    module.upgrade()
    module.upgrade()
assert inspect(engine).has_table("md_file_revisions")

class Storage:
    def __init__(self):
        self.objects={"old":"original", "other":"other article"}
        self.count=0
        self.fail=False
    def get_file_content(self, name): return self.objects[name]
    def upload_content(self, content, **kw):
        if self.fail: raise RuntimeError("synthetic upload failure")
        self.count += 1
        name=f"new-{self.count}"
        self.objects[name]=content
        return {"object_name":name,"size":len(content.encode()),"etag":name}
    def get_file_url(self, name, **kw): return f"http://example.invalid/{name}"
    def delete_file(self, name): self.objects.pop(name,None);return True

storage=Storage()
with Session(engine) as db:
    db.add_all([
        User(id=1, username="synthetic-admin",email="admin@example.invalid",hashed_password="unused",is_active=True,is_superuser=True),
        User(id=2, username="synthetic-owner",email="owner@example.invalid",hashed_password="unused",is_active=True,is_superuser=False),
        User(id=3, username="synthetic-inactive",email="inactive@example.invalid",hashed_password="unused",is_active=False,is_superuser=True),
    ])
    db.flush()
    for i,object_name in [(1,"old"),(2,"other")]:
        db.add(MDFile(id=i,title=f"synthetic {i}",object_name=object_name,bucket_name="test-only",
                      original_filename=f"{i}.md", owner_id=2, proxy_url=f"/mock/{i}", etag=object_name,
                      is_public=False, encrypted=False, word_count=1))
    db.commit()

def db_override():
    with Session(engine) as db: yield db

def identity(x_fixture_user: str = Header(default="")):
    if x_fixture_user not in ("1","2","3"): raise HTTPException(401, "Fixture unauthorized")
    with Session(engine) as db: return db.get(User,int(x_fixture_user))

app=FastAPI()
app.include_router(md_files.router,prefix="/md-files")
app.dependency_overrides[get_db]=db_override
app.dependency_overrides[get_current_user]=identity
client=TestClient(app)
admin={"x-fixture-user":"1"}
base="/md-files/1/revisions"

def save(content=None, **kwargs):
    with Session(engine) as db:
        service=MDFileService(); service.minio_service=storage
        data=MDFileUpdate(**({"content":content} if content is not None else {}),**kwargs)
        return service.update_file(db,1,data,1,True)

def listing():
    r=client.get(base,headers=admin)
    assert r.status_code==200,r.text
    assert r.headers["cache-control"]=="no-store"
    return r.json()

with patch("app.services.md_file._minio_singleton",storage), patch("app.services.md_file.invalidate_cache_on_file_update"), patch("app.services.md_file.invalidate_cache_on_file_delete"):
    assert client.get(base).status_code==401
    assert client.get(base,headers={"x-fixture-user":"2"}).status_code==403
    assert client.get(base,headers={"x-fixture-user":"3"}).status_code==403
    assert listing()=={"revisions":[],"protected":False}
    save("changed")
    row=listing()["revisions"][0]
    assert "content" not in row
    d=client.get(f"{base}/{row['id']}",headers=admin)
    assert d.status_code==200,d.text
    assert d.json()["content"]=="original"
    assert d.headers["cache-control"]=="no-store"
    assert client.get(f"/md-files/2/revisions/{row['id']}",headers=admin).status_code==404
    assert client.get(base+"?limit=21",headers=admin).status_code==422
    save("changed");save(title="metadata only")
    assert len(listing()["revisions"])==1
    storage.fail=True
    try: save("would fail")
    except RuntimeError: pass
    else: raise AssertionError("failed save accepted")
    assert len(listing()["revisions"])==1
    # Encryption transition unsuccessfully staged purge must roll back.
    try: save("---\npassword: protected\n---\nprivate")
    except RuntimeError: pass
    else: raise AssertionError("failed private save accepted")
    assert len(listing()["revisions"])==1
    storage.fail=False
    for i in range(22):save(f"revision {i}")
    rows=listing()["revisions"];assert len(rows)==20
    assert client.get(f"{base}/{rows[0]['id']}",headers=admin).json()["content"]=="revision 20"
    assert client.get(f"{base}/{row['id']}",headers=admin).status_code==404
    newest=rows[0]["id"]
    save("---\npassword: protected\n---\nprivate")
    assert listing()=={"revisions":[],"protected":True}
    assert client.get(f"{base}/{newest}",headers=admin).status_code==404
    with Session(engine) as db: assert db.query(MDFileRevision).count()==0
    save("plain again")
    assert listing()=={"revisions":[],"protected":False}
    save("next plain")
    assert len(listing()["revisions"])==1
    save("---\npassword: [malformed\n---\nprotected")
    assert listing()=={"revisions":[],"protected":True}
    save("plain again")
    save("one more")
    assert len(listing()["revisions"])==1
    with Session(engine) as db:
        db.delete(db.get(MDFile,1)); db.commit()
        assert db.query(MDFileRevision).count()==0
    assert client.get(base,headers=admin).status_code==404

assert protected_source("---\nencrypted: true\n---\nbody")
assert protected_source("---\npassword: 123\n---\nbody")
assert protected_source("---\npassword: \"\"\npassword: 123\n---\nbody")
assert protected_source("---\nencrypted: [\n---\nbody")
assert not protected_source("---\nencrypted: false\npassword: \"\"\n---\nbody")
print("PASS: offline migration, exact source, bounded list/read, scope, admin authorization, no-store, retention, unchanged and failed saves, protected/malformed transition purge, FK cascade")
