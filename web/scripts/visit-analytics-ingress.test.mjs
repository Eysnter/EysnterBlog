import assert from 'node:assert/strict';
import test from 'node:test';
import { analyticsIngress, forwardAnalytics } from '../src/utils/visit-analytics-ingress.ts';
const local='http://127.0.0.1:13471', prod='https://blog.example.com';
const path='/api/v1/visit-analytics/collect/';
const sample={id:'12345678-1234-4234-8234-123456789abc',kind:'view',path:'/posts/article-9/',referrer:'example.org'};
function req(origin=local,over={},body=JSON.stringify(sample),url=origin+path){return new Request(url,{method:'POST',headers:{host:new URL(origin).host,origin,'sec-fetch-site':'same-origin','content-type':'application/json','user-agent':'Demo browser',...over},body});}
test('loopback only local origin and no forged proxy address',()=>{
 const r=req(local,{'x-forwarded-for':'198.51.100.2'}); const result=analyticsIngress(r,'127.0.0.1',{});
 assert.equal(result,null); 
 assert.deepEqual(analyticsIngress(req(),'::ffff:127.0.0.1',{}),{origin:local,address:'127.0.0.1'});
 // Astro Node adapter falls back to its own localhost Request.url while retaining raw Host.
 assert.deepEqual(analyticsIngress(req(local,{},JSON.stringify(sample),'http://localhost:13471'+path),'127.0.0.1',{}),{origin:local,address:'127.0.0.1'});
 for(const r of [req(local,{origin:'https://evil.example'}),req(local,{'sec-fetch-site':'same-site'}),req(local,{cookie:'sid=x'}),req(local,{authorization:'Bearer x'}),req(local,{},JSON.stringify(sample),local+path+'?secret=x')])assert.equal(analyticsIngress(r,'127.0.0.1',{}),null);
 assert.equal(analyticsIngress(req(),'198.51.100.1',{}),null);
});
test('production requires configured origin, HTTPS proxy and exact trusted peer, one IP',()=>{
 const env={BLOG_PUBLIC_ORIGIN:prod,BLOG_ANALYTICS_PROXY_PEERS:'172.29.0.1'}; const make=(h={})=>req(prod,{'x-forwarded-proto':'https','x-forwarded-for':'198.51.100.2',...h});
 assert.deepEqual(analyticsIngress(make(),'172.29.0.1',env),{origin:prod,address:'198.51.100.2'});
 for(const r of [make({origin:'https://evil.example'}),make({host:'blog.example.com.evil.example'}),make({'x-forwarded-for':'198.51.100.2, 127.0.0.1'}),make({'x-forwarded-proto':'http'}),make({'x-forwarded-host':'blog.example.com'}),make({cookie:'private=1'})])assert.equal(analyticsIngress(r,'172.29.0.1',env),null);
 assert.equal(analyticsIngress(make(),'172.29.0.2',env),null);
 assert.equal(analyticsIngress(req(),'127.0.0.1',env),null);
});
test('collector forwards whitelisted data only; ignores consent, oversized and malformed bodies without calling upstream',async()=>{
 let calls=[];const forward=async(url,opts)=>{calls.push({url,opts});return new Response(null,{status:204});};
 const env={BLOG_API_ORIGIN:'http://127.0.0.1:18001'};
 const run=r=>forwardAnalytics(r,'127.0.0.1',env,forward);
 assert.equal((await run(req(local,{dnt:'1'}))).status,204);
 assert.equal((await run(req(local,{'sec-gpc':'1'}))).status,204);
 assert.equal((await run(req(local,{},'x'.repeat(3000)))).status,413);
 assert.equal((await run(req(local,{},JSON.stringify({...sample,secret:'x'})))).status,400);
 assert.equal((await run(req(local,{},JSON.stringify({...sample,path:'/posts/article-9/?token=x'})))).status,400);
 assert.equal(calls.length,0);
 assert.equal((await run(req(local,{referer:'https://private.local/a?token=x'}))).status,204);
 assert.equal(calls.length,1); assert.equal(calls[0].url,'http://127.0.0.1:18001/api/v1/visit-analytics/collect');
 const headers=new Headers(calls[0].opts.headers);
 assert.equal(headers.get('origin'),local);assert.equal(headers.get('x-forwarded-for'),'127.0.0.1');assert.equal(headers.get('referer'),null);assert.equal(headers.get('cookie'),null);
 assert.deepEqual(JSON.parse(calls[0].opts.body),sample);
});

test('advanced event and vital packets carry only explicit UUID/key/numeric values',async()=>{
 let calls=[];const forward=async(url,opts)=>{calls.push(JSON.parse(opts.body));return new Response(null,{status:204});};
 const env={BLOG_API_ORIGIN:'http://127.0.0.1:18001'};const run=body=>forwardAnalytics(req(local,{},JSON.stringify(body)),'127.0.0.1',env,forward);
 const common={id:sample.id,viewId:'87654321-4321-4321-8321-cba987654321'};
 const event={...common,kind:'event',key:'open_project'};const vital={...common,kind:'vital',key:'LCP',value:1234.5};
 assert.equal((await run(event)).status,204);assert.equal((await run(vital)).status,204);assert.deepEqual(calls,[event,vital]);
 for(const invalid of [{...event,key:'email@example.org'},{...event,value:1},{...event,text:'private text'},{...event,path:'/private'},{...event,viewId:'x'},{...vital,key:'private'},{...vital,value:Infinity},{...vital,value:-1},{...vital,value:99999999},{...vital,key:"INP",value:60001},{...vital,referrer:'secret'}])assert.equal((await run(invalid)).status,400);
 assert.equal(calls.length,2);
});
