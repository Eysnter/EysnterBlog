import assert from 'node:assert/strict';
import test from 'node:test';
import { PreviewMemoryCache } from '../src/utils/previewMemoryCache.ts';
test('coalesces duplicate subscribers, caches same object, and expires',async()=>{
 let now=0,calls=0;const cache=new PreviewMemoryCache({now:()=>now,ttl:20,limit:3,maxBytes:100});
 const a=cache.acquire('a',async()=>{calls++;return {name:'public'}});
 const b=cache.acquire('a',async()=>{calls++;return {name:'wrong'}});
 assert.equal(await a.promise,await b.promise);assert.equal(calls,1);assert.equal(cache.peek('a')?.data.name,'public');
 a.release();b.release();now=20;assert.equal(cache.peek('a'),undefined);cache.clear();
});
test('invalidation aborts work, excludes late completion and bounds resident data',async()=>{
 const cache=new PreviewMemoryCache({ttl:20000,limit:2,maxBytes:100});
 let finish;
 const a=cache.acquire('a',()=>new Promise(resolve=>{finish=resolve}));
 await Promise.resolve();cache.clear();finish({name:'old'});
 await assert.rejects(a.promise);assert.equal(cache.peek('a'),undefined);a.release();
 for(const key of ['b','c','d']){const p=cache.acquire(key,async()=>({name:key}));await p.promise;p.release()}
 assert.equal(cache.peek('b'),undefined);assert.ok(cache.peek('c'));cache.clear();
});

test('active background refresh retains prior result until completion; equal data preserves identity',async()=>{
 let now=0;const cache=new PreviewMemoryCache({now:()=>now,ttl:20,limit:3,maxBytes:1000});
 const first=cache.acquire('page',async()=>({name:'same'}));const data=await first.promise;first.release();now=15;
 let finish;const refresh=cache.acquire('page',()=>new Promise(resolve=>{finish=resolve}),true);
 await Promise.resolve();assert.equal(cache.peek('page')?.data,data);
 finish({name:'same'});assert.equal(await refresh.promise,data);refresh.release();
 assert.equal(cache.peek('page')?.expires,35);cache.clear();
});
test('last subscriber release aborts abandoned work without poisoning reusable request',async()=>{
 const cache=new PreviewMemoryCache({ttl:20000,limit:3,maxBytes:1000});
 let signal;const a=cache.acquire('a',s=>{signal=s;return new Promise((_,reject)=>s.addEventListener('abort',()=>reject(Error('canceled'))))});
 const pending=assert.rejects(a.promise);await Promise.resolve();a.release();
 await new Promise(resolve=>setTimeout(resolve,400));await pending;assert.ok(signal.aborted);
 const b=cache.acquire('a',async()=>({name:'fresh'}));assert.equal((await b.promise).name,'fresh');b.release();cache.clear();
});
