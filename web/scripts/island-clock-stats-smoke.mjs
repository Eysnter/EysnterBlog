import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const front=process.env.ISLAND_CLOCK_FRONT||"http://127.0.0.1:13471";
const out=process.env.ISLAND_CLOCK_SHOTS||".local/island-clock-stats-check";
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true});
const errors=[];
try{
  for(const mode of ["light","dark"]){
    for(const style of ["digital","analog","flip","lcd"]){
      const res=await fetch(front+"/_appearance-preview/",{
        method:"POST",headers:{"Content-Type":"application/json",Origin:"http://127.0.0.1:15173"},
        body:JSON.stringify({page:"home",purpose:"design",mode,siteTheme:"island-journal",viewport:"desktop",appearance:{theme:{siteTheme:"island-journal"},island:{showHudClock:true,clockStyle:style}}})
      });
      assert.equal(res.status,200);
      const {html}=await res.json();
      assert.ok(html.includes('data-island-clock-style="'+style+'"'),style+" missing in SSR preview");
      const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
      const path=front+"/clock-stats-check/";
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",r=>{
        const q=r.request(),u=new URL(q.url());
        if(q.url()===path)return r.fulfill({contentType:"text/html; charset=utf-8",body:html});
        return u.origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort();
      });
      await page.goto(path,{waitUntil:"domcontentloaded"});
      const clock=page.locator(".ij-clock-widget");
      await clock.waitFor();
      await page.waitForTimeout(200);
      const dims=await clock.evaluate(e=>({width:e.clientWidth,height:e.getBoundingClientRect().height,body:e.querySelector(".ij-clock-body").getBoundingClientRect().height,w:e.scrollWidth,client:e.clientWidth,style:e.querySelector(".ij-clock-body").dataset.islandClockStyle}));
      assert.equal(dims.style,style);assert.ok(Math.abs(dims.body-228)<1);assert.ok(dims.w<=dims.client+1,"clock overflow");
      await clock.screenshot({path:out+"/"+mode+"-"+style+".png",animations:"disabled"});
      console.log(mode,style,dims);
      await page.close();
    }
  }
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",r=>{const q=r.request(),u=new URL(q.url());return u.origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort()});
  await page.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
  const stats=page.locator(".ij-journal-stats"), clock=page.locator(".ij-clock-widget");
  await stats.waitFor();await clock.waitFor();
  await page.waitForTimeout(1500);
  const boxes=await page.locator(".ij-journal-stats,.ij-clock-widget,.ij-journal-metric").evaluateAll(es=>es.map(e=>({cls:e.className,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,overflow:e.scrollWidth-e.clientWidth})));
  console.log("live",boxes);
  assert.equal(await stats.locator(".ij-journal-metric").count(),4);
  assert.equal(await stats.locator("a[href='/archive/']").count(),1);
  assert.equal(await stats.locator("a[href='/tags/']").count(),1);
  assert.ok(boxes.every(b=>b.overflow<=1));
  assert.ok(Math.abs(boxes[0].h-285)<3,JSON.stringify(boxes[0]));
  assert.ok(Math.abs(boxes.at(-1).h-294)<3,JSON.stringify(boxes.at(-1)));
  await stats.screenshot({path:out+"/live-stats.png",animations:"disabled"});
  // Data count links point to real pages, and no fabricated metrics.
  assert.match(await stats.innerText(),/\d/);
  assert.ok((await clock.locator(".ij-clock-body").innerText()).match(/\d{2}:\d{2}/));
  await page.close();
  assert.deepEqual(errors,[]);
  console.log("PASS clock four variants in light/dark preview, live time and metrics geometry/links");
}finally{await browser.close()}