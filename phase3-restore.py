"""Run only on the local offline copy; leave original and phase1 databases unchanged."""
import sys, hashlib, os, json, re, shutil, subprocess, time
from pathlib import Path
import pymysql

root=Path('.local/phase3').resolve()
source=Path('../.site-tools/witch-mysql').resolve()
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def files(path):
    return {p.relative_to(path).as_posix():digest(p) for p in path.rglob('*') if p.is_file()}
def save(name,obj):
    (root/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf8')
manifest={}
for original,folder in [(source/'data','cold'),(source.parent/'witch-storage/objects','objects'),
                        (Path('../EysnterBlog/src/content/posts'),'posts')]:
    manifest[folder]=files(original)
    if manifest[folder]!=files(root/folder): raise RuntimeError('Snapshot mismatch '+folder)
save('manifest.json',manifest)
print('Verified',{k:len(v) for k,v in manifest.items()},flush=True)
secret=re.search(r"ALTER USER .*?IDENTIFIED BY '([^']+)'",(source/'init.sql').read_text()).group(1)
dbdir=root/'recovery'
if dbdir.resolve()!=dbdir or not (dbdir/'witchcat').is_dir(): raise RuntimeError('Unexpected working copy')
proc=None if '--resume' in sys.argv else subprocess.Popen(['mysqld.exe','--no-defaults','--standalone','--datadir=./recovery','--port=16316',
    '--bind-address=127.0.0.1','--mysqlx=OFF','--skip-log-bin',
    '--event-scheduler=OFF','--skip-replica-start','--log-error=rehearsal.err'],cwd=root)
verified=False
conn=None
try:
    for i in range(60):
        if proc and proc.poll() is not None: raise RuntimeError('Check recovery/rehearsal.err')
        try:
            conn=pymysql.connect(host='127.0.0.1',port=16316,user='root',password=secret,connect_timeout=2,autocommit=True)
            break
        except pymysql.OperationalError as e:
            if e.args[0]!=2003: raise
            time.sleep(.5)
    if not conn: raise RuntimeError('Startup timeout')
    c=conn.cursor()
    c.execute('select @@datadir,@@server_uuid,@@pid_file')
    directory,uuid,pidfile=c.fetchone()
    pidpath=dbdir/Path(pidfile).name
    pid=pidpath.read_text().strip()
    listeners=subprocess.check_output(['netstat.exe','-ano','-p','TCP']).decode(errors='ignore')
    if (Path(directory).parts[-4:]!=dbdir.parts[-4:] or uuid not in (dbdir/'auto.cnf').read_text()
            or not re.search(r'127\.0\.0\.1:16316\s+0\.0\.0\.0:0\s+\S+\s+'+pid+r'\s*$',listeners,re.M)):
        raise RuntimeError('Unexpected instance')
    verified=True
    def tables(db):
        c.execute("select table_name from information_schema.tables where table_schema=%s order by table_name",(db,))
        result={}
        for (table,) in c.fetchall():
            name=chr(96)+db+chr(96)+'.'+chr(96)+table.replace(chr(96),chr(96)*2)+chr(96)
            c.execute('select count(*) from '+name)
            count=c.fetchone()[0]
            c.execute('CHECKSUM TABLE '+name+' EXTENDED')
            result[table]=[count,c.fetchone()[1]]
        return result
    initial=tables('witchcat')
    save('tables.json',initial)
    print('Tables',len(initial),'posts',initial.get('md_files'),'archives',initial.get('md_files_archive'),flush=True)
    options=['--no-defaults','--host=127.0.0.1','--port=16316','--user=root','--default-character-set=utf8mb4']
    env={**os.environ,'MYSQL_PWD':secret}
    dump=root/'witchcat.sql'
    if not dump.exists():
        tmp=root/'pending.sql'
        with tmp.open('wb') as out:
            subprocess.run(['mysqldump.exe',*options,'--single-transaction','--hex-blob','--no-tablespaces',
                '--set-gtid-purged=OFF','--routines','--events','witchcat'],stdout=out,env=env,check=True)
        tmp.rename(dump)
    dest='restored_'+str(int(time.time()))
    c.execute('create database '+dest+' character set utf8mb4')
    with dump.open('rb') as src:
        subprocess.run(['mysql.exe',*options,dest],stdin=src,env=env,check=True)
    restored=tables(dest)
    if restored!=initial or any(v[1] is None for v in restored.values()): raise RuntimeError('Table comparison failed')
    shutil.copytree(root/'objects',root/dest)
    if files(root/dest)!=manifest['objects']: raise RuntimeError('Object restore failed')
    c.execute('select id,original_filename,is_public,encrypted,published,bucket_name,object_name,file_size,etag from '+dest+'.md_files order by id')
    rows=[dict(zip([x[0] for x in c.description],r)) for r in c.fetchall()]
    for r in rows:
        r['published']=str(r['published'] or '')
        key=r['bucket_name']+'/'+r['object_name']+'._S3rver_object'
        if key not in manifest['objects']: raise RuntimeError('Missing object '+str(r['id']))
        data=(root/dest/key).read_bytes()
        r['sha256']=manifest['objects'][key]
        r['size_ok']=len(data)==r['file_size']
        r['etag_ok']=hashlib.md5(data).hexdigest()==(r['etag'] or '').strip('"')
        print(r['id'],r['original_filename'] if r['is_public'] and not r['encrypted'] else 'restricted',r['size_ok'],r['etag_ok'])
    save('inventory.json',rows)
    save('restore.json',dict(schema=dest,dump=digest(dump),tables=len(initial),rows=sum(v[0] for v in initial.values()),objects=len(manifest['objects'])))
finally:
    if conn and verified:
        conn.cursor().execute('SHUTDOWN')
        conn.close()
    if proc and verified: proc.wait(timeout=30)
