import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const base="http://127.0.0.1:15173/api/v1/";
const site="http://127.0.0.1:13471/";
const api="http://127.0.0.1:18001/public/";
const login=await fetch(base+"auth/login",{method:"POST",body:new URLSearchParams({username:"preview",password:readFileSync(".local/admin.txt","utf8").trim()})});
assert.equal(login.status,200);
const headers={Authorization:"Bearer "+(await login.json()).access_token,"Content-Type":"application/json"};
async function admin(path,method,body,status){
 const r=await fetch(base+path,{method,headers,body:JSON.stringify(body)});
 if(status) {assert.equal(r.status,status,path);return}
 assert.ok(r.ok,path+" "+r.status+" "+(r.ok?"":(await r.text()).slice(0,220)));
 if(r.status!==204)return r.json();
}
async function read(url){
 const response=await fetch(url,{redirect:"manual"});
 assert.equal(response.status,200,url);
 return response.text();
}
for(const page of "skills projects friends compass anime games timeline moments albums music sponsors".split(" ")){
 assert.ok(Array.isArray(JSON.parse(await read(api+page))));
 await read(site+page+"/");
}
const title="preview-check-"+Date.now();
for(const [path,page,extra] of [["albums","albums",{}],["diaries","moments",{content:"<script>alert(1)</script>"}]]){
 const row=await admin(path+"/","POST",{title,is_public:false,...extra});
 const target=path+"/"+row.id;
 try{
  assert.ok(!(await read(api+page)).includes(title));
  if(path==="albums"){
   await admin(target+"/external","POST",{url:"javascript:alert(1)"},422);
   await admin(target+"/external","POST",{url:"https://img.eysnter.cn/"+title+".jpg"});
   assert.equal((await fetch(api+page+"/"+row.id)).status,404);
  }
  await admin(target,"PUT",{is_public:true});
  assert.ok((await read(site+page+"/")).includes(title),page);
  if(path==="albums"){
   assert.ok((await read(site+"albums/"+row.id+"/")).includes(title+".jpg"));
   const list=await admin("albums/?public_only=false","GET");
   assert.ok(list.albums.some(a=>a.id===row.id),"admin list lost public album");
   const photo=(await admin(target,"GET")).photos[0];
   try {
    await admin(target,"PUT",{cover_photo_id:photo.id});
    await admin("albums/photos/"+photo.id,"DELETE");
    assert.equal((await admin(target,"GET")).photos.length,0);
   } finally {await admin(target,"PUT",{cover_photo_id:null})}
  }
  else {
   const moment=JSON.parse(await read(api+page)).find(item=>item.id===String(row.id));
   assert.ok(moment.markdown.includes("<script>"));
   assert.ok(!moment.html.includes("<script>"));
   assert.ok(!(await read(site+page+"/")).includes("<script>alert(1)</script>"));
  }
  await admin(target,"PUT",{is_public:false});
  assert.ok(!(await read(site+page+"/")).includes(title));
 }finally{await admin(target,"DELETE")}
}
console.log("11 pages, publish, revoke, external photo, HTML escaping passed");

const url="https://example.org/"+title;
const failures=[];
for(const [path,page,body] of [
 ["skills","skills",{name:title,category:"数据库"}],
 ["links","friends",{name:title,url}],
 ["resource-links","compass",{title,url}],
 ["timelines","timeline",{title,start_date:"2025-01-01T00:00:00",is_public:true}],
 ["anime-watchlist","anime",{title,url:"https://www.bilibili.com/bangumi/play/ss1"}],
 ["game-showcase","games",{title}],
 ["music-libraries","music",{title,netease_playlist_id:String(Date.now()),netease_url:"https://music.163.com/",is_public:true}],
 ["sponsors","sponsors",{name:title}],
]){
 let row;
 try{
  row=await admin(path+"/","POST",body);
  assert.ok(row.id);
  assert.ok((await read(api+page)).includes(title),"projection");
  assert.ok((await read(site+page+"/")).includes(title),"SSR");
  console.log("PASS",page);
 }catch(e){failures.push([page,e.message])}
 finally{if(row?.id)await admin(path+"/"+row.id,"DELETE")}
}
console.log(failures);
assert.equal(failures.length,0);

const form=new FormData();
form.set('title',title);
form.set('file',new Blob(['## '+title+'\n**hello**'],{type:'text/markdown'}),'test.md');
const upload=await fetch(base+'about/upload',{method:'POST',headers:{Authorization:headers.Authorization},body:form});
assert.equal(upload.status,200);
const about=await upload.json();
try{assert.ok((await read(site+'about/')).includes(title))}finally{await admin('about/'+about.id,'DELETE')}
assert.ok(!(await read(site+'about/')).includes(title));
console.log('PASS about');

const profile=await (await fetch(base+"site-config/public")).json();
for(const key of ["site_icon","profile_image"]){
 const asset=profile[key]?.split("/api/v1/proxy/oss/")[1];
 if(asset?.startsWith("site_images/")){
  const route="media/assets/"+asset+"/";
  const image=await fetch(site+route);
  assert.equal(image.status,200,route);
  assert.match(image.headers.get("content-type"),/^image\//);
  console.log("PASS",key);
 }
}