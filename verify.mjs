import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const api='http://127.0.0.1:15173/api/v1';
const site='http://127.0.0.1:13471';
const url=api+'/md-files/';
const login=await fetch(api+'/auth/login',{method:'POST',body:new URLSearchParams({username:'preview',password:readFileSync('.local/admin.txt','utf8').trim()})});
assert.equal(login.status,200,'login');
const token=(await login.json()).access_token;
async function write(method,path,data){
 const res=await fetch(url+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)});
 assert.ok(res.ok,method+' '+path+' '+res.status);
 return res.json();
}
async function page(path,status=200){
 const res=await fetch(site+path);
 assert.equal(res.status,status,path);
 assert.match(res.headers.get('cache-control')||'',/no-store/);
 return res.text();
}
assert.ok([401,403].includes((await fetch(url)).status));
const name='Test'+Date.now();
const {id}=await write('POST','',{title:name,content:'private',filename:name+'.md',is_public:false});
const path='/posts/article-'+id+'/';
async function hidden(){
 await page(path,404);
 assert.ok(!(await page('/')).includes(name));
}
await hidden();
for(let i=1;i<=20;i++){
 const title=name+'-v'+i+'-end';
 const content='## '+title+'\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1))\n\n```mysql\nSELECT 1;\n```';
 await write('PUT',id,{title,content,is_public:true});
 const home=await page('/');
 assert.ok(home.includes(title)&&home.includes(path),'home '+i);
 const detail=await page(path); assert.ok(detail.includes('expressive-code'));
 assert.ok(detail.includes('>'+title+'</h2>')&&!detail.includes('<script>alert(1)')&&!detail.includes('href="javascript:'),'body '+i);
 console.log(i,detail.match(/data-revision="([a-f0-9]+)"/)?.[1]);
}
await write('PUT',id,{is_public:false});
await hidden();
await write('PUT',id,{is_public:true,encrypted:true});
await hidden();
await write('PUT',id,{encrypted:false,published:'2099-01-01'});
await hidden();
await write('PUT',id,{published:'2020-01-01',content:'---\ndraft: true\n---\nsecret'});
await hidden();
await write('PUT',id,{content:'restored'});
assert.ok((await page(path)).includes('restored'));
await write('DELETE',id);
await hidden();
console.log('PASS',id);

