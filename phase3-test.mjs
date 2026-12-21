import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const base="http://127.0.0.1:15173/api/v1";
const site="http://127.0.0.1:13471";
const login=await fetch(base+"/auth/login",{method:"POST",body:new URLSearchParams({username:"preview",password:readFileSync(".local/admin.txt","utf8").trim()})});
assert.equal(login.status,200);
const token=(await login.json()).access_token;
const archives=await fetch(base+"/md-file-archive/archives",{headers:{Authorization:"Bearer "+token}});
assert.equal(archives.status,200);
assert.equal((await archives.json()).length,2);
assert.ok([401,403].includes((await fetch(base+"/md-file-archive/archives")).status));
const data=JSON.parse(readFileSync(".local/phase3/comparison.json","utf8"));
const list=await (await fetch("http://127.0.0.1:18001/articles")).json();
assert.equal(list.length,14);
for (const r of data){
 if(r.state==="archive"||r.state==="local-only"){
  assert.equal((await fetch(site+(r.old||r.local))).status,404);
  continue;
 }
 const id=r.old.split("/").pop();
 const res=await fetch(base+"/md-files/"+id+"/content",{headers:{Authorization:"Bearer "+token}});
 assert.equal(res.status,200);
 const obj=await res.json();
 assert.equal(createHash("sha256").update(obj.content).digest("hex"),r.disk.raw);
 const canonical="/posts/article-"+id+"/";
 for(const link of [r.old,r.local,"/zh"+r.local]){
  let redirect=await fetch(site+link,{redirect:"manual"});
  if(redirect.status===301){
   const normalized=new URL(redirect.headers.get("location"),site);
   assert.equal(normalized.href,site+link+"/");
   redirect=await fetch(normalized,{redirect:"manual"});
  }
  assert.ok([302,307].includes(redirect.status),link+" "+redirect.status);
  assert.equal(new URL(redirect.headers.get("location"),site).pathname,canonical);
 }
 const page=await fetch(site+canonical);
 assert.equal(page.status,200);
 const html=await page.text();
 assert.ok(html.includes('data-revision="'+list.find(p=>p.id===Number(id)).revision+'"'));
 console.log('PASS',id,r.name);
}
console.log("PASS all 14 and archived paths");
