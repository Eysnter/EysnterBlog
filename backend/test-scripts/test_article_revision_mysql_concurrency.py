"""Local-only real MySQL lock test. Never opens the personal phase3 database."""
import os
import re
import time
import uuid
import threading
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import Session

os.environ.update(
    ENV_FILE=".env.test", ENVIRONMENT="development",
    DATABASE_URL="sqlite:///revision-concurrency-unused.sqlite",
    MINIO_ENDPOINT="127.0.0.1:19000", MINIO_ACCESS_KEY="test-only-access-key",
    MINIO_SECRET_KEY="test-only-storage-secret", MINIO_BUCKET_NAME="test-only",
    MINIO_SECURE="false", REDIS_URL="redis://127.0.0.1:16379/15",
)
from app.models import Base, User, MDFile, MDFileRevision
from app.services.md_file import MDFileService
from app.services.md_file_revision import prepare_revisions
from app.schemas.md_file import MDFileUpdate
from app.api.v1.md_files import _revision_article, list_article_revisions, read_article_revision
from fastapi import Response, HTTPException
from loguru import logger
logger.remove()

schema = "eysnter_revision_test_" + uuid.uuid4().hex
assert re.fullmatch(r"eysnter_revision_test_[0-9a-f]{32}", schema) and schema != "phase3"
password = (Path(__file__).resolve().parents[2]/".local/mysql.txt").read_text().strip()
assert password
base_url = URL.create("mysql+pymysql",username="root",password=password,host="127.0.0.1",port=15316)
control = create_engine(base_url, hide_parameters=True,pool_pre_ping=True)
engine = None
created = False

class Storage:
    def __init__(self): self.objects={"old":"current plaintext"};self.n=0
    def get_file_content(self,name): return self.objects[name]
    def upload_content(self,content,**kw):
        self.n += 1;name=f"new-{self.n}";self.objects[name]=content
        return {"object_name":name,"size":len(content.encode()),"etag":name}
    def get_file_url(self,name,**kw): return f"http://example.invalid/{name}"
    def delete_file(self,name):self.objects.pop(name,None);return True

storage=Storage()
admin=User(id=1,username="test-admin",email="test@example.invalid",hashed_password="unused",is_active=True,is_superuser=True)

try:
    with control.begin() as conn:
        assert conn.scalar(text("SELECT DATABASE()")) is None
        conn.execute(text(f"CREATE DATABASE `{schema}` CHARACTER SET utf8mb4"))
        created=True
    engine=create_engine(base_url.set(database=schema),hide_parameters=True,pool_pre_ping=True,isolation_level="REPEATABLE READ")
    with engine.connect() as conn: assert conn.scalar(text("SELECT DATABASE()")) == schema
    Base.metadata.create_all(engine,tables=[User.__table__,MDFile.__table__,MDFileRevision.__table__])
    with Session(engine) as db:
        db.add(admin);db.flush()
        file=MDFile(id=1,title="synthetic test",original_filename="test.md",object_name="old",bucket_name="test-only",owner_id=1,proxy_url="/test",encrypted=False,is_public=False,word_count=1,etag="old")
        db.add(file);db.flush()
        prepare_revisions(db,file,"historical plaintext","current plaintext",False)
        db.commit()
        rid=db.query(MDFileRevision.id).scalar()

    # Reader has already checked live protection and holds a shared lock. An
    # explicit update cannot enable protection or purge until reader exits.
    reader_ready=threading.Event();reader_release=threading.Event()
    writer_started=threading.Event();writer_done=threading.Event()
    errors=[]
    def reader():
        try:
            with Session(engine) as db:
                assert not _revision_article(db,1,db.get(User,1))
                row=db.query(MDFileRevision).filter_by(file_id=1,id=rid).with_for_update(read=True).one()
                assert row.content=="historical plaintext"
                reader_ready.set()
                assert reader_release.wait(8)
        except Exception as e:errors.append(type(e).__name__);reader_ready.set()
    def writer():
        try:
            with Session(engine) as db:
                writer_started.set()
                service=MDFileService();service.minio_service=storage
                service.update_file(db,1,MDFileUpdate(content="---\npassword: synthetic\n---\nprotected now"),1,True)
                writer_done.set()
        except Exception as e:errors.append(type(e).__name__);writer_done.set()
    with patch("app.services.md_file._minio_singleton",storage),patch("app.services.md_file.invalidate_cache_on_file_update"):
        r=threading.Thread(target=reader); w=threading.Thread(target=writer)
        r.start();assert reader_ready.wait(5)
        w.start();assert writer_started.wait(5)
        start=time.monotonic()
        try: assert not writer_done.wait(.5), "Writer bypassed reader's shared lock"
        finally: reader_release.set()
        r.join(8);w.join(8)
        assert not r.is_alive() and not w.is_alive() and not errors,errors
        assert writer_done.is_set()
        with Session(engine) as db:
            user=db.get(User,1)
            res=Response();v=list_article_revisions(1,res,20,db,user)
            assert v.protected and not v.revisions
            assert res.headers["cache-control"]=="no-store"
            try:read_article_revision(1,rid,Response(),db,user)
            except HTTPException as e:assert e.status_code==404
            else:raise AssertionError("Protected detail still available")
            assert db.query(MDFileRevision).count()==0
        print("PASS real MySQL: reader shared lock blocks writer for >=500ms; after successful protection commit history list protected/empty, detail 404 and stored revisions 0")
finally:
    if engine:engine.dispose()
    if created:
        assert re.fullmatch(r"eysnter_revision_test_[0-9a-f]{32}", schema)
        with control.begin() as conn:
            assert conn.scalar(text("SELECT DATABASE()")) is None
            conn.execute(text(f"DROP DATABASE `{schema}`"))
            assert not conn.scalar(text("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name=:name"),{"name":schema})
        print("PASS isolated temporary schema removed")
    control.dispose()
