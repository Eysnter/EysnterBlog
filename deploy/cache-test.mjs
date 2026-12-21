import {createServer} from "node:http";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
let revision="v1", reads=0;
const api=createServer((req,res)=>{
 res.setHeader("content-type","application/json");
 if(req.url==="/articles/1"){
  reads++;
  if(!revision){res.writeHead(404);res.end("{}");return}
  res.end(JSON.stringify({title:"test",description:"",category:"",tags:[],published:"2026-01-01",revision,body:"## content-"+revision}));
 }else res.end(JSON.stringify(req.url.includes("site-config")?{site_name:"test"}:[]));
});
await new Promise(resolve=>api.listen(0,"127.0.0.1",resolve));
const host="http://127.0.0.1:";
const proc=spawn(process.execPath,["dist-phase5/server/entry.mjs"],{cwd:new URL("../web/",import.meta.url),
 env:{...process.env,HOST:"127.0.0.1",PORT:"13473",ASTRO_NODE_LOGGING:"disabled",BLOG_API_ORIGIN:host+api.address().port},windowsHide:true});
try{
 for(let i=0;i<60;i++){
  if(proc.exitCode!==null)throw Error("startup failed");
  try{await fetch(host+"13473/");break}catch{await sleep(100)}
 }
 for(revision of ["v1","v1","v2",null]){
  const res=await fetch(host+"13473/posts/article-1/");
  const html=await res.text();
  assert.equal(res.status,revision?200:404);
  assert.match(res.headers.get("cache-control"),/no-store/);
  for(const value of ["v1","v2"])assert.equal(html.includes("content-"+value),value===revision);
 }
 assert.equal(reads,4);
 console.log("PASS: repeated read, revision replacement and withdrawal");
}finally{proc.kill();api.close()}
