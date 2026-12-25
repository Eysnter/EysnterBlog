import assert from "node:assert/strict";
import { test } from "node:test";
import { analyticsPath, externalReferrer, privacyOptOut, createVisitState, bindVisitAnalytics, visitEventKeys, normalizeVital } from "../../src/utils/visit-analytics-tracker.ts";
test("restricts public routes, strips query and fragment", () => {
  assert.equal(analyticsPath("/posts/article-42/?token=private#secret"), "/posts/article-42/");
  assert.equal(analyticsPath("/2"), "/2/");
  assert.equal(analyticsPath("/"), "/");
  for (const path of ["/admin/","/posts/secret/","/_appearance-preview","/api/private","/404.html","//evil.test","/posts/article-1/extra","/albums/private-token/"]) assert.equal(analyticsPath(path), null);
});
test("referrer only external hostname, explicit privacy signals", () => {
  assert.equal(externalReferrer("https://example.org/private?token=x", "blog.example.org"), "example.org");
  assert.equal(externalReferrer("https://blog.example.org/private", "blog.example.org"), undefined);
  assert.equal(externalReferrer("file:///private", "blog.example.org"), undefined);
  assert.equal(privacyOptOut("1", false), true);
  assert.equal(privacyOptOut("yes", false), true);
  assert.equal(privacyOptOut("0", true), true);
  assert.equal(privacyOptOut("0", false), false);
});
test("visible seconds monotonic, hidden time excluded, repeated flush dedup", () => {
  const v=createVisitState("uuid","/");
  v.resume(1000);
  assert.equal(v.flush(2500),1);
  v.pause(3100);
  assert.equal(v.flush(10000),2);
  assert.equal(v.flush(18000),null);
  v.resume(20000);
  assert.equal(v.flush(21500),3);
  assert.equal(v.flush(21500),null);
});

function browser({enabled = true, dnt = "0", gpc = false, hidden = false} = {}) {
  const calls = []; let now = 0; let heart;
  const doc = Object.assign(new EventTarget(), {
    readyState: "complete", visibilityState: hidden ? "hidden" : "visible",
    referrer: "https://before.example/path?private=x", documentElement: {hasAttribute: () => false},
    querySelector: () => null, getElementById: () => ({dataset: {visitAnalytics: enabled ? "true" : undefined}})
  });
  const loc = {hostname:"blog.example", pathname:"/"};
  let n=0;
  const win = Object.assign(new EventTarget(), {
    document:doc, location:loc, navigator:{doNotTrack:dnt,globalPrivacyControl:gpc},
    performance:{now:()=>now}, crypto:{randomUUID:()=>String(++n)},
    history:{pushState(_state,_title,url){loc.pathname = new URL(url,"https://blog.example").pathname;},replaceState(_state,_title,url){loc.pathname = new URL(url,"https://blog.example").pathname;}},
    fetch: async (url,init)=>{calls.push({url,init,payload:JSON.parse(init.body)});},
    setInterval(fn){heart=fn;}
  });
  win.top=win;
  bindVisitAnalytics(win);
  const fire = (event,target=doc)=>target.dispatchEvent(new Event(event));
  return {calls,doc,win,fire,advance:(ms)=>{now+=ms;},heartbeat:()=>heart()};
}
test("committed navigation only, visibility and bfcache account visible time", () => {
  const b = browser();
  assert.equal(b.calls.length,1);
  assert.deepEqual(b.calls[0].payload,{id:"1",kind:"view",path:"/",referrer:"before.example"});
  assert.equal(b.calls[0].init.credentials,"omit");
  assert.equal(b.calls[0].url,"/api/v1/visit-analytics/collect/");
  b.advance(2100);
  b.win.history.pushState(null,"","/posts/article-6/?secret=1");
  assert.equal(b.calls.length,1);
  b.fire("swup:page:view");
  assert.equal(b.calls.length,3);
  assert.deepEqual(b.calls[1].payload,{id:"1",kind:"engagement",path:"/",seconds:2});
  assert.deepEqual(b.calls[2].payload,{id:"2",kind:"view",path:"/posts/article-6/"});
  b.fire("swup:page:view"); assert.equal(b.calls.length,3);
  b.advance(3100);
  b.doc.visibilityState="hidden";b.fire("visibilitychange");
  assert.equal(b.calls.at(-1).payload.seconds,3);
  b.advance(12000);
  b.fire("pagehide",b.win);
  b.doc.visibilityState="visible";b.fire("pageshow",b.win);
  assert.equal(b.calls.filter(c=>c.payload.kind==="view").length,2);
  b.advance(2000); b.heartbeat();
  assert.equal(b.calls.at(-1).payload.seconds,5);
});
test("disabled and privacy preference block even actual committed navigation", () => {
  for(const options of [{enabled:false},{dnt:"1"},{gpc:true}]){
    const b=browser(options);
    b.win.history.pushState(null,"","/posts/article-3/");
    b.fire("swup:page:view");b.advance(2000);b.heartbeat();b.fire("pagehide",b.win);
    assert.equal(b.calls.length,0);
  }
  const b=browser({hidden:true});assert.equal(b.calls.length,0);
  b.win.history.pushState(null,"","/posts/article-7/");b.fire("swup:page:view");
  assert.equal(b.calls.length,0);
  b.doc.visibilityState="visible";b.fire("visibilitychange");
  assert.equal(b.calls.length,1);assert.equal(b.calls[0].payload.path,"/posts/article-7/");
});

test("only configured static event names and bounded actual vitality metrics", () => {
 assert.deepEqual(visitEventKeys(["copy_link","bad URL","ID","a","a","x".repeat(41)]), ["copy_link","a"]);
 assert.deepEqual(visitEventKeys(null), []);
 assert.equal(normalizeVital("CLS",0.135924),0.135924);
 assert.equal(normalizeVital("LCP",200),200);
 for(const [key,value] of [["DOM",5],["INP",-1],["CLS",11],["FCP",Infinity],["TTFB",120001],["LCP","250"]]) assert.equal(normalizeVital(key,value),null);
});
