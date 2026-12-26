
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const base=process.env.TEST_ORIGIN||"http://127.0.0.1:13471";
const browser=await chromium.launch({channel:"chrome",headless:true});
const context=await browser.newContext({viewport:{width:1440,height:960}, reducedMotion:"reduce", extraHTTPHeaders:{DNT:"1"}});
const page=await context.newPage();
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
await context.route("**/*",async route=>{
 const url=new URL(route.request().url());
 if(url.origin!==base || ["media"].includes(route.request().resourceType()))return route.abort();
 if(url.pathname==="/api/friends-health")return route.fulfill({json:{checked_at:"2026-12-26T05:00:00.000Z",items:{"1":{status:"online"},"2":{status:"slow"},"3":{status:"offline"}}}});
 if(!["GET","HEAD"].includes(route.request().method()))return route.abort();
 return route.continue();
});
async function open(path){
 await page.goto(base+path+(path.includes("?")?"&":"?")+"siteTheme=island-journal",{waitUntil:"domcontentloaded"});
 await page.locator("html[data-site-theme='island-journal']").waitFor();
 await page.waitForTimeout(700);
}
try {
 await open("/friends/");
 const overview=page.locator(".ij-friend-overview"), health=page.locator(".ij-friend-health"), letters=page.locator(".ij-friend-letters");
 assert(await overview.count(),"friend overview mounted");
 assert(await health.count(),"health widget mounted");
 assert(await letters.count(),"friend letters mounted");
 assert.match(await health.locator(".ij-lighthouse-head strong").textContent(),/—/);
 await health.locator(".ij-friend-action").click();
 await health.locator(".ij-lighthouse-head strong").filter({hasText:"67%"}).waitFor();
 assert.match(await health.locator(".ij-signal-legend").textContent(),/在线1.*较慢1.*离线1/s);
 assert(await letters.locator(".ij-letter-paper").count()>=1);
 const next=letters.locator(".ij-letter-nav button").last();
 if(await next.count()&&await next.isEnabled()){
  const before=await letters.locator(".ij-letter-subject").first().textContent();
  await next.click();
  await page.waitForTimeout(150);
  const after=await letters.locator(".ij-letter-subject").first().textContent();
  assert.notEqual(after,before);
 }
 await overview.locator('a[href*="show=rss"]').click();
 await page.waitForTimeout(1000);
 assert(await page.locator('#ij-friend-results .ij-source-filter[aria-pressed="true"]').filter({hasText:"已订阅"}).count(),"RSS filter applied");
 await page.locator('#ij-friend-results .ij-source-filter').filter({hasText:"全部"}).click();
 assert(await page.locator('#ij-friend-results .ij-source-filter[aria-pressed="true"]').filter({hasText:"全部"}).count(),"clear applied");
 await open("/circle/");
 const source=page.locator('.ij-widget-host[data-island-widget="circle-sources"] a[href*="source="]').first();
 if(await source.count()){
  const name=await source.textContent();
  await source.click();
  await page.waitForTimeout(1200);
  const selected=await page.locator('#ij-circle-results button[aria-pressed="true"]').textContent();
  assert(!selected.includes("全部动态"));
  console.log("source filter",name,selected);
 }
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:960});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"overflow at "+width);
 }
 assert.deepEqual(errors,[]);
 console.log("PASS: friend overview/RSS filter, mocked health counts+ratio, letter pager, source links, no overflow/page errors.");
} finally{await browser.close()}
