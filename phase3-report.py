from pathlib import Path
from difflib import unified_diff
from hashlib import sha256
import json
base=Path('.local/phase3')
def read(f):
    return json.loads((base/f).read_text('utf8'))
rows=read('comparison.json')
source=read('inventory.json')
out=['# 文章核对清单','','旧库数字 ID 路径取自 witchBlog 的 Next.js 路由。Shirone 路径按文件名推导。正式站未切换。','','|旧站路径|Shirone 候选路径|正文比对|原库公开|对象校验|','|---|---|---|---|---|']
for r in rows:
    if r['state']=='local-only': continue
    match=next((i for i in rows if i.get('disk') and i['disk']['body']==r['db']['body']),None)
    status={'exact':'文件完全一致','conflict':'版本差异','archive':'归档','same-body':'正文一致','db-only':'仅旧库'}[r['state']]
    if r['state']=='conflict':
        record=next(x for x in source if x['original_filename']==r['name'])
        orig=(base/'objects'/record['bucket_name']/(record['object_name']+'._S3rver_object')).read_text('utf8')
        new=(base/'posts'/r['name']).read_text('utf8')
        path=base/(r['name']+'.diff')
        path.write_text(''.join(unified_diff(orig.splitlines(True),new.splitlines(True),'witchBlog','Shirone')),encoding='utf8')
        status=f'[{status}]({path.name})'
    if match and r['state']=='archive': status+='，与本地正文一致'
    local=r['local'] or (match['local'] if match else '—')
    out.append(f"|{r['old']}|{local}|{status}|{r['public']}|{r['verified']}|")
(base/'清单.md').write_text('\n'.join(out),encoding='utf8')
for folder,root in [('cold',Path('../.site-tools/witch-mysql/data')),('objects',Path('../.site-tools/witch-storage/objects')),('posts',Path('../EysnterBlog/src/content/posts'))]:
    actual={p.relative_to(root).as_posix():sha256(p.read_bytes()).hexdigest() for p in root.rglob('*') if p.is_file()}
    assert actual==read('manifest.json')[folder],folder
print('Source checksums unchanged. Inventory:',len(out)-5)
