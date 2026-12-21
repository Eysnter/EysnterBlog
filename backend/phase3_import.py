"""One-time local import. Refuse any non-empty target."""
import io,json,re
from datetime import date,datetime
from hashlib import sha256
from pathlib import Path
from sqlalchemy import create_engine,text
from sqlalchemy.orm import Session
import frontmatter
from minio import Minio
from app.models import Base
from app.models.md_file import MDFile
from app.models.md_file_archive import MDFileArchive
from app.models.user import User
from app.models.site_config import SiteConfig
from app.core.security import get_password_hash

local=Path('../.local')
base=local/'phase3'
def read(name):
    return json.loads((base/name).read_text('utf8'))
def secret(name):
    return (local/(name+'.txt')).read_text().strip()
records=read('comparison.json')
active=[r for r in records if r['state'] in ('exact','conflict')]
assert len(active)==14 and {r['old'].split('/')[-1] for r in active if r['state']=='conflict'}=={'1','2','6','13'}
pending=[]
for r in active:
    assert r['verified'] and r['public'] and not r['disk']['hidden']
    name=r['name']
    assert re.fullmatch(r'note-[a-z0-9-]+\.md',name)
    raw=(base/'posts'/name).read_bytes()
    assert sha256(raw).hexdigest()==r['disk']['raw']
    pending.append((int(r['old'].split('/')[-1]),name,raw,None))
for r in read('archives.json'):
    key=r['bucket_name']+'/'+r['object_name']+'._S3rver_object'
    assert key in read('manifest.json')['objects']
    raw=(base/read('restore.json')['schema']/key).read_bytes()
    assert sha256(raw).hexdigest()==read('manifest.json')['objects'][key]
    pending.append((r['id'],r['original_filename'],raw,r))
assert len(pending)==16
url='mysql+pymysql://root:'+secret('mysql')+'@127.0.0.1:15316/'
with create_engine(url).begin() as conn:
    assert 'EysnterBlog-phase1' in conn.scalar(text('select @@datadir'))
    conn.execute(text('CREATE DATABASE IF NOT EXISTS phase3 CHARACTER SET utf8mb4'))
engine=create_engine(url+'phase3')
Base.metadata.create_all(engine)
bucket='phase3-files'
store=Minio('127.0.0.1:19001',access_key='phase1',secret_key=secret('storage'),secure=False,region='us-east-1')
if not store.bucket_exists(bucket): store.make_bucket(bucket)
with Session(engine) as db:
    if any(db.query(m).first() for m in (User,SiteConfig,MDFile,MDFileArchive)):
        raise RuntimeError('Target already populated')
    db.add(User(id=1,username='preview',email='preview@example.org',is_superuser=True,
                hashed_password=get_password_hash(secret('admin'))))
    db.add(SiteConfig(site_name='Eysnter Blog'))
    db.flush()
    for i,name,data,archive in pending:
        post=frontmatter.loads(data.decode('utf-8-sig'))
        key=('archive/' if archive else '')+'md_files/'+sha256(data).hexdigest()+'.md'
        existing=list(store.list_objects(bucket,prefix=key))
        if not existing:
            store.put_object(bucket,key,io.BytesIO(data),len(data),content_type='text/markdown')
        with store.get_object(bucket,key) as response:
            assert response.read()==data
        tags=post.get('tags') or []
        common=dict(id=i,owner_id=1,title=str(post.get('title') or name),description=post.get('description'),
            original_filename=name,bucket_name=bucket,file_size=len(data),etag=store.stat_object(bucket,key).etag,
            word_count=len(re.findall(r'\w+',post.content)),is_public=True,encrypted=False,
            tags=','.join(map(str,tags)) if isinstance(tags,list) else str(tags),category=post.get('category'),
            author=post.get('author'),pinned=bool(post.get('pinned')),parsed_metadata=json.loads(json.dumps(post.metadata,default=str)))
        if archive:
            common.update(is_public=bool(archive['is_public']),encrypted=bool(archive['encrypted']))
            db.add(MDFileArchive(**common,original_file_id=archive['original_id'],archive_object_name=key,
                   archive_date=datetime.fromisoformat(archive['archived']),archive_reason=archive['reason'],published=archive['published']=='1'))
        else:
            day=date.fromisoformat(str(post.get('published'))[:10])
            assert day<=date.today()
            db.add(MDFile(**common,object_name=key,published=day,proxy_url='/api/v1/proxy/md/'+str(i)))
        print(i,name,len(data))
    db.commit()
    print('Verified objects and committed',db.query(MDFile).count(),db.query(MDFileArchive).count())
