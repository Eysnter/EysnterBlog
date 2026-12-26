import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base=process.env.FRONTEND_SMOKE_URL||"http://127.0.0.1:13471";
const b=await chromium.launch({channel:"chrome",headless:true});
const failures=[];
try{
 const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 await p.route("**/*",r=>{let q=r.request(),u=new URL(q.url());return u.origin===base&&q.method()==="GET"&&q.resourceType()!=="media"&&q.resourceType()!=="image"&&!/\.(mp3|wav|ogg|mp4|m4a|flac|webm)$/i.test(u.pathname)?r.continue():r.abort()});
 await p.goto(base+"/albums/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});await p.waitForTimeout(1000);
 const cover=await p.locator(".ij-col-main .ij-post-card").first().count();
 if(cover){
  const visible=await p.locator(".ij-album-cover-fallback").first().isVisible();
  console.log("album cover fallback",visible);
  if(!visible)failures.push("album cover fallback");
  const img=p.locator(".ij-album-cover img").first();
  if(await img.count() && await img.isVisible())failures.push("failed album image obscures fallback");
 }
 await p.goto(base+"/guestbook/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});await p.waitForTimeout(500);
 const labels=await p.locator('.ij-comment-inputs label').count();
 console.log("comment field labels",labels);
 if(labels<3)failures.push("comment field labels");
 const inputs=await p.locator(".ij-comment-inputs input").count();
 if(inputs>=3&&labels>=3){
  await p.locator(".ij-comment-inputs input").first().fill("UI regression test");
  if(!await p.locator(".ij-comment-inputs label").first().isVisible())failures.push("label after typing");
 }
}finally{await b.close()}
assert.deepEqual(failures,[]);
