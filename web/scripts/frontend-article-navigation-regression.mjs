import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const base=process.env.FRONTEND_SMOKE_URL||"http://127.0.0.1:13471";const b=await chromium.launch({channel:"chrome",headless:true});
const fail=[];const check=(ok,label,data)=>{console.log(ok?"PASS":"FAIL",label,JSON.stringify(data));if(!ok)fail.push(label)};
try{
const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
await p.route("**/*",r=>{const q=r.request(),u=new URL(q.url());return u.origin===base&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|m4a|flac|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort()});
await p.addInitScript(()=>localStorage.setItem("eysnter-island-display-v1",JSON.stringify({mobileCompactHero:true,excludeFeatured:true})));
await p.goto(base+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});await p.waitForTimeout(1100);
let m=await p.evaluate(()=>{const root=document.documentElement;const h=document.querySelector(".ij-wp-hero");const feature=new Set([...document.querySelectorAll('[data-island-center-module="center-home-featured"] a[href^="/posts/"]')].map(a=>a.getAttribute("href")));const posts=[...document.querySelectorAll('[data-center-card="home-post-card"] .ij-post-title-link')].map(a=>a.getAttribute("href"));return {compact:root.dataset.ijMobileCompactHero,hero:h?.getBoundingClientRect().height,duplicate:posts.filter(u=>feature.has(u)),featured:feature.size,posts:posts.length}});
check(m.compact==="true"&&(!m.hero||m.hero<800),"mobile compact preference",m);
check(m.featured===0||m.duplicate.length===0,"featured deduplicated only on request",m);
await p.goto(base+"/?siteTheme=shirone",{waitUntil:"domcontentloaded"});await p.waitForTimeout(350);
const btn=p.locator("[data-category-scroll-next]");check(await btn.isVisible(),"category next affordance",await btn.count());
if(await btn.isVisible()){const list=p.locator(".category-bar-list"),x=await list.evaluate(e=>e.scrollLeft);await btn.click();await p.waitForTimeout(400);check(await list.evaluate(e=>e.scrollLeft)>x,"category next actually scrolls",await list.evaluate(e=>e.scrollLeft))}
const path=await p.locator('a[href^="/posts/"]').first().getAttribute("href");
if(path){await p.setViewportSize({width:1440,height:900});await p.goto(base+path+"?siteTheme=shirone",{waitUntil:"domcontentloaded"});const duplicate=await p.locator(".banner-stage__copy--context").isVisible();check(!duplicate,"article title not duplicated in wallpaper",duplicate);}
}finally{await b.close()}
assert.deepEqual(fail,[]);
