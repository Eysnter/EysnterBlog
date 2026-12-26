import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const front=process.env.ISLAND_CARD_FRONT||"http://127.0.0.1:13476";
const browser=await chromium.launch({channel:"chrome",headless:true});
const base={pageWidthDual:1840,sidebarLeftWidth:260,sidebarRightWidth:260,columnGap:22,listMode:"list-right",pageSize:4,sidebarEnable:true,sidebarArrangement:"dual",showHomeCarousel:false,postCardCoverWidth:42,postCardCoverRatio:"4:3",postCardCoverFit:"contain",postCardExcerptLines:5,postCardTagLimit:1,postCardShowDate:true,postCardShowCategory:true};
async function preview(meta,density="auto",width=1920,theme="island-journal"){
 const response=await fetch(front+"/_appearance-preview/",{method:"POST",headers:{"Content-Type":"application/json",Origin:"http://127.0.0.1:15173"},body:JSON.stringify({page:"home",purpose:"design",mode:"light",siteTheme:theme,viewport:width<600?"mobile":"desktop",appearance:{theme:{siteTheme:theme},layout:{listMode:"list",cardMetaStyle:"shirone"},island:{...base,postCardMetaStyle:meta,postCardDensity:density}}})});
 assert.equal(response.status,200);
 const {html}=await response.json();
 const page=await browser.newPage({viewport:{width,height:960},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 const target=front+"/__island-card-test/";
 await page.route("**/*",r=>{const q=r.request(),u=new URL(q.url());if(q.url()===target)return r.fulfill({contentType:"text/html; charset=utf-8",body:html});return u.origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort()});
 await page.goto(target,{waitUntil:"domcontentloaded"});await page.locator('[data-center-card="home-post-card"]').first().waitFor();return page;
}
try{
 const record=[];
 for(const meta of ["journal","icons","top-text","bottom-text"]){
  const p=await preview(meta);
  const card=p.locator('.ij-post-card--has-cover[data-island-card-meta]').first();await card.scrollIntoViewIfNeeded();
  const x=await card.evaluate(el=>{
    const box=s=>el.querySelector(s)?.getBoundingClientRect(),css=s=>getComputedStyle(el.querySelector(s));
    return {meta:el.dataset.islandCardMeta,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,minHeight:parseFloat(getComputedStyle(el).minHeight),titleY:box(".ij-post-title").y,excerptY:box(".ij-post-excerpt").y,metaY:box(".ij-post-meta-top,.ij-post-details-bottom")?.y,coverX:box(".ij-post-cover-wrap").x,titleRight:box(".ij-post-title-link").right,ratio:box(".ij-post-cover-wrap").width/box(".ij-post-cover-wrap").height,fit:css(".ij-post-cover-wrap img").objectFit,clamp:css(".ij-post-excerpt").webkitLineClamp,tags:el.querySelectorAll(".ij-post-footer .ij-post-chips a").length};
  });
  assert.equal(x.meta,meta);assert.ok(x.coverX>x.titleRight-1,JSON.stringify(x));assert.ok(Math.abs(x.ratio-4/3)<.02,JSON.stringify(x));assert.equal(x.fit,"contain");assert.equal(x.clamp,"5");assert.ok(x.tags<=1);if(meta==="journal")assert.ok(x.metaY<x.titleY);else if(meta==="bottom-text")assert.ok(x.metaY>x.excerptY);else assert.ok(x.metaY>x.titleY&&x.metaY<x.excerptY);
  if(x.width>=820)assert.ok(x.minHeight>=200,JSON.stringify(x));record.push(x);await p.close();
 }
 const desktop=await preview("journal","compact");const compact=await desktop.locator('.ij-post-card--has-cover[data-island-card-meta]').first().evaluate(el=>parseFloat(getComputedStyle(el).minHeight));assert.ok(Number.isNaN(compact)||compact<200);await desktop.close();
 const phone=await preview("icons","auto",390);const mobile=await phone.locator('.ij-post-card--has-cover[data-island-card-meta]').first().evaluate(el=>({display:getComputedStyle(el).display,width:el.getBoundingClientRect().width,minHeight:getComputedStyle(el).minHeight}));assert.equal(mobile.display,"flex");assert.ok(mobile.width<=390);assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await phone.close();
 const shirone=await preview("bottom-text","comfortable",1920,"shirone");assert.equal(await shirone.locator('[data-island-card-meta]').count(),0);assert.ok(await shirone.locator('.m3-blog-postcard__meta').count()>0);await shirone.close();
 console.log("PASS native cards, metadata ordering, cover fit and ratio, wide row height, phone fallback, Shirone isolation",JSON.stringify({record,mobile,compact}));
}finally{await browser.close()}
