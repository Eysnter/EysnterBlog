import assert from "node:assert/strict";
import test from "node:test";
import { workbenchIngress } from "../src/utils/workbench-ingress.ts";
const front="https://blog.eysnter.cn", parent="https://admin.eysnter.cn";
const env={BLOG_PUBLIC_ORIGIN:front,BLOG_WORKBENCH_PARENT_ORIGIN:parent};
const url=new URL("http://localhost:3000/_appearance-preview");
const make=(headers={})=>new Request(url,{headers:{host:"blog.eysnter.cn",origin:parent,...headers}});
test("production requires explicit exact pair and loopback upstream",()=>{
 assert.deepEqual(workbenchIngress(make(),url,"127.0.0.1",env,"preview"),{frontOrigin:front,parentOrigin:parent});
 for(const config of [{},{BLOG_PUBLIC_ORIGIN:front},{...env,BLOG_WORKBENCH_PARENT_ORIGIN:"https://evil.example"},{...env,BLOG_PUBLIC_ORIGIN:front+"/"}]){
  assert.equal(workbenchIngress(make(),url,"127.0.0.1",config,"preview"),null);
 }
 assert.equal(workbenchIngress(make(),url,"10.0.0.1",env,"preview"),null);
 for (const header of [{host:"blog.eysnter.cn.evil.example"},{origin:parent+".evil.example"},{origin:"null"},{origin:front},{cookie:"probe=1"},{authorization:"Bearer dummy"},{forwarded:"for=127.0.0.1"},{'x-forwarded-for':"127.0.0.1"},{'x-forwarded-host':"blog.eysnter.cn"}]){
  assert.equal(workbenchIngress(make(header),url,"127.0.0.1",env,"preview"),null);
 }
 assert.equal(workbenchIngress(make(),new URL(url+"?draft=test"),"127.0.0.1",env,"preview"),null);
});
test("production broker can be embedded only by pinned parent; no credential requests",()=>{
 const get=headers=>new Request(url,{headers:{host:"blog.eysnter.cn",...headers}});
 assert.deepEqual(workbenchIngress(get({}),url,"::ffff:127.0.0.1",env,"broker"),{frontOrigin:front,parentOrigin:parent});
 assert.equal(workbenchIngress(get({origin:"https://evil.example"}),url,"127.0.0.1",env,"broker"),null);
 assert.equal(workbenchIngress(get({cookie:"probe=1"}),url,"127.0.0.1",env,"broker"),null);
});
test("local isolated fixture remains available, production never falls back to local",()=>{
 for (const h of ["127.0.0.1","localhost"]) {
  const local=new URL("http://localhost:13471/_workbench-frame/");
  const request=new Request(local,{headers:{host:h+":13471",origin:"http://"+h+":15173"}});
  assert.deepEqual(workbenchIngress(request,local,"::1",{},"broker"),{frontOrigin:"http://"+h+":13471",parentOrigin:"http://"+h+":15173"});
  assert.equal(workbenchIngress(request,local,"::1",env,"broker"),null);
  assert.equal(workbenchIngress(request,local,"192.168.1.5",{},"broker"),null);
  assert.ok(workbenchIngress(request,local,"127.0.0.1",{},"preview"));
 }
});
