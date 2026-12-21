import {writeFileSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
const site='http://127.0.0.1:13472';
const gallery='http://127.0.0.1:3088/api/public/gallery';
const paths=['/','/archive/','/posts/article-8/','/posts/article-13/','/search.json?q=MySQL','/rss.xml'];
const records=[];
async function request(group,url){
 const start=performance.now();
 let status=0,bytes=0,ok=false;
 try{
  const res=await fetch(url,{signal:AbortSignal.timeout(15000)});
  status=res.status;
  const body=await res.text();
  bytes=Buffer.byteLength(body);
  ok=status===200 && (url===gallery ? !!JSON.parse(body) :
   url.includes('/posts/') ? body.includes('data-revision=') :
   url.includes('search.json') ? JSON.parse(body).length>0 :
   url.endsWith('.xml') ? body.includes('<item>') : body.includes('/posts/article-'));
 }catch(e){status=e.name}
 records.push({group,url,status,ok,bytes,ms:Math.round(performance.now()-start)});
 return ok;
}
async function probe(group,n){
 for(let i=0;i<n;i++){await request(group,gallery);await sleep(200)}
}
if(!await request('first',site+'/')) throw Error(JSON.stringify(records));
for(const path of paths)await request('warmup',site+path);
await probe('idle',40);
for(const concurrency of [1,2,4]){
 const group='c'+concurrency;
 let running=true;
 const samples=(async()=>{while(running)await probe('gallery-'+group,1)})();
 let next=0;
 const start=performance.now();
 await Promise.all(Array.from({length:concurrency},async()=>{
  while(next<180)await request(group,site+paths[next++%paths.length]);
 }));
 running=false;
 console.log(group,(180000/(performance.now()-start)).toFixed(2),'req/s');
 await samples;
 writeFileSync('.local/phase4.json',JSON.stringify(records,null,2));
}
for(const [group,items] of Object.entries(Object.groupBy(records,r=>r.group))){
 const d=items.map(i=>i.ms).sort((a,b)=>a-b);
 console.log(group,items.length,'errors',items.filter(i=>!i.ok).length,'p50/p95/max',...[.5,.95,1].map(q=>d[Math.ceil(q*d.length)-1]));
}


