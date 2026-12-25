/** Integration test for the real, built Astro Node ingress. No live DB or outside requests. */
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
const entry=resolve(process.argv[2]||'dist/server/entry.mjs');
const origin=process.argv[3]||'https://blog.example.com';
const host=new URL(origin).host;
const body=JSON.stringify({id:'01234567-89ab-4cde-8f01-23456789abcd',kind:'view',path:'/',referrer:'source.example.com'});
const requests=[];
const api=http.createServer(async(req,res)=>{const chunks=[];for await(const chunk of req)chunks.push(chunk);requests.push({path:req.url,headers:req.headers,body:Buffer.concat(chunks).toString()});res.writeHead(204);res.end();});
const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server.address().port)));
const close=server=>new Promise(resolve=>server.close(resolve));
const probe=async port=>new Promise(resolve=>{const s=net.connect(port,'127.0.0.1');s.once('connect',()=>{s.destroy();resolve(true)});s.once('error',()=>resolve(false));});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const apiPort=await listen(api);const reserve=net.createServer();const frontPort=await listen(reserve);await close(reserve);
const child=spawn(process.execPath,[entry],{cwd:process.cwd(),env:{...process.env,HOST:'127.0.0.1',PORT:String(frontPort),ASTRO_NODE_LOGGING:'disabled',BLOG_PUBLIC_ORIGIN:origin,BLOG_API_ORIGIN:`http://127.0.0.1:${apiPort}`,BLOG_ANALYTICS_PROXY_PEERS:''},windowsHide:true,stdio:'ignore'});
const request=(over={},payload=body)=>new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port:frontPort,path:'/api/v1/visit-analytics/collect/',method:'POST',headers:{host,origin,'sec-fetch-site':'same-origin','content-type':'application/json','content-length':Buffer.byteLength(payload),'user-agent':'Mozilla/5.0 Chrome/120.0.0.0','x-forwarded-proto':'https','x-forwarded-for':'198.51.100.2',...over}},res=>{res.resume();res.once('end',()=>resolve(res.statusCode))});req.once('error',reject);req.end(payload)});
try{
 for(let i=0;i<60&&!await probe(frontPort);i++)await sleep(100);
 assert.equal(await probe(frontPort),true,'staged Astro listening');
 assert.equal(await request(),204);
 assert.equal(requests.length,1);assert.equal(requests[0].path,'/api/v1/visit-analytics/collect');assert.equal(requests[0].headers.origin,origin);assert.equal(requests[0].headers['x-forwarded-for'],'198.51.100.2');assert.equal(requests[0].body,body);assert.equal(requests[0].headers.cookie,undefined);assert.equal(requests[0].headers.authorization,undefined);
 for(const over of [{origin:'https://untrusted.example'},{'sec-fetch-site':'same-site'},{host:host+'.evil.example'},{'x-forwarded-for':'198.51.100.2, 127.0.0.1'},{authorization:'Bearer private'},{cookie:'private=secret'}])assert.equal(await request(over),403);
 assert.equal(await request({dnt:'1'}),204);assert.equal(await request({'sec-gpc':'1'}),204);assert.equal(requests.length,1);
 const viewId='01234567-89ab-4cde-8f01-23456789abcd';const base={id:'87654321-4321-4321-8321-cba987654321',viewId};const event={...base,kind:'event',key:'article_open'};const vital={...base,kind:'vital',key:'LCP',value:1234.5};
 assert.equal(await request({},JSON.stringify(event)),204);assert.equal(await request({},JSON.stringify(vital)),204);assert.deepEqual(requests.slice(1).map(r=>JSON.parse(r.body)),[event,vital]);
 assert.equal(await request({},JSON.stringify({...event,url:'https://private.example/?email=x'})),400);assert.equal(await request({},JSON.stringify({...vital,key:'INP',value:60001})),400);assert.equal(requests.length,3);
 console.log('PASS actual built Astro production ingress: exact HTTPS-origin proxy, only sanitized view/event/vital synthetic requests, denied cross-origin/credentials/XFF, honored DNT/GPC');
}finally{child.kill();if(child.exitCode===null)await once(child,'exit');await close(api);}
