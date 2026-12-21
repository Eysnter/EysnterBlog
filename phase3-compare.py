from pathlib import Path
from hashlib import sha256,md5
import json,re,frontmatter,csv,io
from datetime import date
base=Path('.local/phase3')
def read(name):
    return json.loads((base/name).read_text(encoding='utf8'))
def digest(data):
    return sha256(data).hexdigest()
restore=read('restore.json')
dump=(base/'witchcat.sql').read_bytes()
assert digest(dump)==restore['dump']
rows=read('inventory.json')
for stmt in dump.decode().splitlines():
    if not stmt.startswith('INSERT INTO '+chr(96)+'md_files_archive'+chr(96)+' VALUES '): continue
    values=stmt.split(' VALUES ',1)[1][1:-2]
    for fields in csv.reader(io.StringIO(re.sub(r'\),\((?=\d+,)', '\n',values)),quotechar="'",escapechar='\\'):
        assert len(fields)==25
        rows.append(dict(archive=True,original_id=int(fields[0]),archived=fields[19],reason=fields[20],id=int(fields[22]),original_filename=fields[3],object_name=fields[4],
            bucket_name=fields[5],file_size=int(fields[6]),etag=fields[8],is_public=fields[10]=='1',encrypted=fields[16]=='1',published=fields[12]))
save_archives=[r for r in rows if r.get('archive')]
(base/'archives.json').write_text(json.dumps(save_archives,ensure_ascii=False),encoding='utf8')
assert sum(bool(r.get('archive')) for r in rows)==read('tables.json')['md_files_archive'][0]
def inspect(data):
    post=frontmatter.loads(data.decode('utf-8-sig'))
    day=str(post.get('published',''))[:10]
    hidden=any(post.get(key) for key in ['draft','hidden','encrypted','private','password']) or day>date.today().isoformat()
    body=post.content.replace('\r\n','\n').strip()
    return dict(raw=digest(data),body=digest(body.encode()),hidden=hidden,slug=post.get('alias') or post.get('permalink'))
local={p.name:inspect(p.read_bytes()) for p in (base/'posts').glob('*.md')}
result=[]
for r in rows:
    path=r['bucket_name']+'/'+r['object_name']+'._S3rver_object'
    assert path in read('manifest.json')['objects']
    raw=(base/restore['schema']/path).read_bytes()
    assert digest(raw)==read('manifest.json')['objects'][path]
    info=inspect(raw)
    name=r['original_filename']
    oldid=('archive-' if r.get('archive') else '')+str(r['id'])
    item=local.get(name) if not r.get('archive') else None
    state='archive' if r.get('archive') else 'db-only' if not item else 'exact' if item['raw']==info['raw'] else 'same-body' if item['body']==info['body'] else 'conflict'
    public=bool(r['is_public'] and not r['encrypted'] and not info['hidden'] and r['published']<=date.today().isoformat())
    ok=len(raw)==r['file_size'] and md5(raw).hexdigest()==r['etag'].strip('"')
    result.append(dict(name=name,old='/zh/posts/'+oldid,local='/posts/'+(item['slug'] or Path(name).stem)+'/' if item else None,
        state=state,db=info,disk=item,public=public,verified=ok))
    print(oldid,state,public,ok,name if public else '[restricted]',item and item['slug'])
for name,item in local.items():
    if not any(r['name']==name and r['disk'] for r in result):
        result.append(dict(name=name,state='local-only',disk=item,local='/posts/'+(item['slug'] or Path(name).stem)+'/'))
        print('local-only',name if not item['hidden'] else '[restricted]')
(base/'comparison.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
