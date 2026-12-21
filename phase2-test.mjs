import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const base='http://127.0.0.1:15173/api/v1';
const site='http://127.0.0.1:13471';
const login=await fetch(base+'/auth/login',{method:'POST',body:new URLSearchParams({username:'preview',password:readFileSync('.local/admin.txt','utf8').trim()})});
assert.equal(login.status,200);
const token=(await login.json()).access_token;
async function api(path,method='GET',body){
 const res=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.ok(res.ok,path+' '+res.status);
 return res.json();
}
async function check(path,needle,expected=true){
 console.log(path,expected);const r=await fetch(site+path);
 assert.equal(r.status,200,path);
 assert.match(r.headers.get('cache-control')||'',/no-store/,path);
 assert.equal((await r.text()).includes(needle),expected,path);
}
const original=await api('/site-config/active');
const config='/site-config/'+original.id;
const name='PhaseTwo'+Date.now();
const routes=['/archive/','/rss.xml','/atom.xml','/rss/','/atom/','/search.json?q=UniqueBody'];
await check('/archive/','never-expected',false);
assert.ok([401,403].includes((await fetch(base+config,{method:'PUT',body:'{}',headers:{'Content-Type':'application/json'}})).status));
let id;
try{
 await api(config,'PUT',{site_name:name,site_signature:'PhaseTwoBio'});
 await check('/',name);
 await check('/rss.xml',name);
 id=(await api('/md-files/','POST',{filename:name+'.md',title:name+'Article',category:name+'Category',tags:name+'Tag',content:'UniqueBody <script>alert(1)</script>',is_public:true})).id;
 for(const path of routes) await check(path,name+'Article');
 await check('/categories/',name+'Category');await check('/tags/',name+'Tag');await check('/',name+'Category');
 await check('/search.json?q=UniqueBody','<script>',false);
 await api('/md-files/'+id,'PUT',{title:name+'Edited',content:'UniqueBody updated'});
 for(const path of routes) await check(path,name+'Edited');
 await api('/md-files/'+id,'PUT',{is_public:false});
 for(const path of routes) await check(path,name+'Edited',false);
 await check('/categories/',name+'Category',false);await check('/tags/',name+'Tag',false);
 console.log('PASS public edit private',routes);
} finally {
 await api(config,'PUT',{site_name:original.site_name,site_signature:original.site_signature});
 if(id) await api('/md-files/'+id,'DELETE');
}
await check('/rss.xml',name,false);
console.log('PASS restored');
