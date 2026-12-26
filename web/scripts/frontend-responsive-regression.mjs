import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const front = process.env.FRONTEND_SMOKE_URL || "http://127.0.0.1:13471";
const browser = await chromium.launch({channel: "chrome", headless: true});
const failures = [];
const check = (ok, label, data) => { console.log(ok ? "PASS" : "FAIL", label, JSON.stringify(data)); if (!ok) failures.push(label); };
try {
  for (const width of [390, 768, 1440]) {
    const page = await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
    await page.route("**/*",r=>{const q=r.request(),u=new URL(q.url());return u.origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort()});
    for (const path of ["dashboard","skills","bills"]) {
      await page.goto(front+"/"+path+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
      await page.waitForTimeout(850);
      const sizes=await page.evaluate(()=>{const el=document.querySelector(".ij-col-main"),bound=el.getBoundingClientRect();const bad=[...el.querySelectorAll(".ij-tape-wrap,.ij-widget-card,.ij-dash-kpi-grid")].filter(e=>e.getBoundingClientRect().width>0 && e.getBoundingClientRect().right>bound.right+2).map(e=>Math.round(e.getBoundingClientRect().right-bound.right));return {width:Math.round(bound.width),bad};});
      check(sizes.bad.length===0, "island "+path+" "+width,sizes);
    }
    for(const path of ["music","skills","dashboard","friends","circle"]){
      await page.goto(front+"/"+path+"/?siteTheme=shirone",{waitUntil:"domcontentloaded"});
      const positions=await page.evaluate(()=>{const center=document.querySelector(".wc3-center"),left=document.querySelector(".wc3-left");return {center:center?.getBoundingClientRect().top,left:left?.getBoundingClientRect().top}});
      check(width>=1024||positions.left===undefined||positions.center<positions.left,"fresh main-first "+path+" "+width,positions);
    }
    for(const theme of ["shirone","island-journal"]){
      await page.goto(front+"/archive/?siteTheme="+theme,{waitUntil:"domcontentloaded"});
      await page.waitForTimeout(350);
      const result=await page.evaluate(theme=>{const groups=theme==="shirone"?[...document.querySelectorAll(".m3-blog-archive__group")].map(g=>[...g.querySelectorAll("a")].map(a=>a.textContent.match(/\b\d{2}-\d{2}\b/)?.[0]).filter(Boolean)):[...document.querySelectorAll(".ij-col-main .ij-widget-card")].map(g=>[...g.querySelectorAll('a[href^="/posts/"]')].map(a=>a.textContent.match(/\b\d{2}-\d{2}\b/)?.[0]).filter(Boolean));return {groups:groups.filter(g=>g.length),tabs:[...document.querySelectorAll("[role=tab]")].map(e=>Math.round(e.getBoundingClientRect().height))}},theme);
      check(result.groups.length>0&&result.groups.every(g=>g.every((d,i)=>i===0||d<=g[i-1])),"archive sorted "+theme+" "+width,result.groups.map(g=>g.slice(0,6)));
      if(theme==="island-journal"&&width<768) check(result.tabs.length===3&&Math.max(...result.tabs)<=64,"island archive tabs "+width,result.tabs);
    }
    await page.close();
  }
} finally {await browser.close();}
assert.deepEqual(failures,[]);
