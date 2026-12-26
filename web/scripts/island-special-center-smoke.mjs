import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const front = process.env.ISLAND_CENTER_FRONT || "http://127.0.0.1:13476";
const browser = await chromium.launch({channel:"chrome",headless:true});
const cases = [
 ["friends",["center-friends-list","center-friends-hero","center-friends-filter","center-friends-site-card","center-friends-apply"]],
 ["circle",["center-circle-list","center-circle-filter","center-circle-hero","center-circle-random","center-circle-pagination"]],
 ["music",["center-music-tracks","center-music-header","center-music-playlists"]],
 ["skills",["center-skills-list","center-skills-filter","center-skills-hero","center-skills-radar"]],
 ["post",["center-post-comments","center-post-body","center-post-nav"]],
];
const page=await browser.newPage({viewport:{width:1600,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
let html="";
const url=front+"/__center-module-smoke/";
await page.route("**/*",r=>{const q=r.request();if(q.url()===url)return r.fulfill({contentType:"text/html; charset=utf-8",body:html});return new URL(q.url()).origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(new URL(q.url()).pathname)?r.continue():r.abort()});
try{
 for(const [scope,ids] of cases){
  const configured={left:[],right:[],center:ids.map(id=>({id,slot:"top"}))};
  const result=await fetch(front+"/_appearance-preview/",{method:"POST",headers:{"Content-Type":"application/json",Origin:"http://127.0.0.1:15173"},body:JSON.stringify({page:scope,purpose:"design",mode:"light",siteTheme:"island-journal",viewport:"desktop",appearance:{theme:{siteTheme:"island-journal"},islandPageWidgets:{[scope]:configured}}})});
  assert.equal(result.status,200,scope);
  ({html}=await result.json());
  await page.goto(url,{waitUntil:"domcontentloaded"});
  const actual=await page.locator("[data-island-center-module]").evaluateAll(els=>els.map(el=>el.getAttribute("data-island-center-module")));
  assert.deepEqual(actual,ids,scope+" real DOM module order");
  const nodes=await page.locator("[data-island-center-module]").evaluateAll(els=>els.map(el=>({id:el.getAttribute("data-island-center-module"),display:getComputedStyle(el).display})));
  assert.ok(nodes.every(x=>x.display==="contents"),scope+" wrapper does not add sizing geometry");
  for(const width of [1600,390]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),scope+" overflows at "+width)}
  console.log("PASS",scope,actual.join(" -> "));
 }
}finally{await browser.close()}
