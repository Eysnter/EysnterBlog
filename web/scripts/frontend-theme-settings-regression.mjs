import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.env.FRONTEND_SMOKE_URL||"http://127.0.0.1:13471";const b=await chromium.launch({channel:"chrome",headless:true});
const failures=[];const check=(ok,label,data)=>{console.log(ok?"PASS":"FAIL",label,JSON.stringify(data));if(!ok)failures.push(label)};
try{
 for(const theme of ["shirone","island-journal"]){
 const req=await fetch(base+"/_appearance-preview/",{method:"POST",headers:{"Content-Type":"application/json",Origin:"http://127.0.0.1:15173"},body:JSON.stringify({page:"music",purpose:"design",mode:"light",siteTheme:theme,viewport:"mobile",appearance:{theme:{siteTheme:theme},banner:{innerBannerMode:"hidden"},layout:{mobileMainFirst:false},island:{mobileMainFirst:false,mobileCompactHero:true,excludeFeatured:true,innerWallpaperMode:"none"}}})});
 const raw=await req.json();const html=raw.html||"";
 check(req.ok&&html.includes(theme==="shirone"?'data-mobile-main-first="false"':'data-ij-mobile-main-first="false"'),theme+" configurable order",req.status);
 if(theme==="shirone")check(html.includes('data-inner-banner-mode="hidden"'),"fresh independent inner banner",req.status);
 const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 await p.route("**/*",r=>{const q=r.request(),u=new URL(q.url());return u.origin===base&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|m4a|flac|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort()});
 await p.goto(base+"/posts/article-6/?siteTheme="+theme,{waitUntil:"domcontentloaded"});await p.waitForTimeout(500);
 if(theme==="shirone")check(await p.locator("#floating-controls").evaluate(e=>getComputedStyle(e).flexDirection)==="row","fresh compact FAB row");
 await p.evaluate(()=>scrollTo(0,1000));await p.waitForTimeout(450);
 if(theme==="shirone")check(await p.locator("#floating-controls").evaluate(e=>e.hasAttribute("inert")),"fresh FAB hidden when reading downward");
 else check(await p.locator('[class*="animal-backtop-"]').first().evaluate(e=>getComputedStyle(e).visibility)==="hidden","island backtop hidden when reading downward");
 await p.evaluate(()=>scrollBy(0,-150));await p.waitForTimeout(400);
 if(theme==="island-journal")check(await p.locator('[class*="animal-backtop-"]').first().evaluate(e=>getComputedStyle(e).visibility)!=="hidden","island backtop restored upward");
 await p.close();
 }
}finally{await b.close()}
assert.deepEqual(failures,[]);
