import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.env.FRONTEND_SMOKE_URL||"http://127.0.0.1:13471", b=await chromium.launch({channel:"chrome",headless:true});const fails=[];
const check=(ok,label,data)=>{console.log(ok?"PASS":"FAIL",label,JSON.stringify(data));if(!ok)fails.push(label)};
try{
const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
await p.route("**/*",r=>{let q=r.request(),u=new URL(q.url());return u.origin===base&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|m4a|flac|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort()});
await p.goto(base+"/music/?siteTheme=shirone",{waitUntil:"domcontentloaded"});const fresh=await p.locator(".wm-track-row").count();
await p.goto(base+"/music/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});await p.waitForTimeout(600);const all=p.locator(".ij-music-shelf .ij-music-chip").first();await all.click();const island=await p.locator(".ij-music-track").count();
check(fresh===island&&fresh>0,"two themes same music library",{fresh,island});
const mini=p.locator(".ij-music-widget .ij-music-seek").first();if(await mini.count())check(!await mini.isVisible(),"music hall compact sidebar controls",await mini.count());
await p.goto(base+"/friends/?siteTheme=shirone",{waitUntil:"domcontentloaded"});await p.waitForTimeout(250);const group=await p.locator(".fam-group").first().locator("a").evaluateAll(es=>es.map(e=>e.href));if(group.length)check(new Set(group).size===group.length,"friend marquee unique primary group",group.length);
await p.goto(base+"/projects/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});const boiler=await p.locator(".ij-col-main .ij-post-excerpt").evaluateAll(es=>es.some(e=>/Contribute to .* development by creating an account on GitHub/i.test(e.textContent)));check(!boiler,"project boilerplate stripped",boiler);
}finally{await b.close()}
assert.deepEqual(fails,[]);
