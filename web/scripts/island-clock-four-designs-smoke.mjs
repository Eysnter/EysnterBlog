import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {mkdir} from "node:fs/promises";
const front=process.env.ISLAND_CLOCK_FRONT||"http://127.0.0.1:13476";
const out=process.env.ISLAND_CLOCK_SHOTS||".local/island-clock-four-designs";
const browser=await chromium.launch({channel:"chrome",headless:true});
await mkdir(out,{recursive:true});
const styles=["digital","analog","flip","lcd"], errors=[];
async function preview(style,mode,width=1440,sidebarWidth=276,custom=false){
 const row={id:"island-clock",slot:"top",clockStyle:style,customTitle:"岛屿时刻",...(custom?{cardBg:{mode:"color",color:"#ff00ff",opacity:100},surfaceStyle:"borderless"}:{})};
 const res=await fetch(front+"/_appearance-preview/",{
 method:"POST",headers:{"Content-Type":"application/json",Origin:"http://127.0.0.1:15173"},
 body:JSON.stringify({page:"home",purpose:"design",mode,siteTheme:"island-journal",viewport:width<500?"mobile":"desktop",appearance:{theme:{siteTheme:"island-journal"},island:{clockStyle:style,showHudClock:false,sidebarEnable:true,sidebarArrangement:"dual",sidebarRightWidth:sidebarWidth},islandPageWidgets:{home:{left:[],right:[row]}}}})
 });
 assert.equal(res.status,200);
 const {html}=await res.json();
 assert.ok(html.includes('data-island-clock-style="'+style+'"'),style+" missing in SSR preview");
 const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 const path=front+"/clock-four-design-check/";
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>{
  const q=r.request(),u=new URL(q.url());
  if(q.url()===path)return r.fulfill({contentType:"text/html; charset=utf-8",body:html});
  return u.origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort();
 });
 await page.goto(path,{waitUntil:"domcontentloaded"});
 const clock=page.locator(".ij-clock-widget--"+style);
 await clock.waitFor();
 await clock.scrollIntoViewIfNeeded();
 await page.waitForTimeout(120);
 const dims=await clock.evaluate(e=>{
  const box=e.getBoundingClientRect(),body=e.querySelector(".ij-clock-body"),cs=getComputedStyle(e);
  return {width:box.width,height:box.height,body:body.getBoundingClientRect().height,
   overflow:e.scrollWidth-e.clientWidth,innerOverflow:body.scrollWidth-body.clientWidth,bg:cs.backgroundColor,bgImage:cs.backgroundImage,border:cs.borderTopColor,style:body.dataset.islandClockStyle,
   label:body.getAttribute("aria-label"),host:e.closest(".ij-widget-host")?.dataset.widgetBg};
 });
 assert.equal(dims.style,style);
 assert.ok(Math.abs(dims.height-294)<3,JSON.stringify(dims));
 assert.ok(Math.abs(dims.body-228)<1,JSON.stringify(dims));
 assert.ok(dims.overflow<=1&&dims.innerOverflow<=1,"clock overflow "+JSON.stringify(dims));
 assert.match(dims.label,/\d{2}:\d{2}:\d{2}/);
 if(custom){
  assert.equal(dims.host,"color");
  assert.equal(dims.bgImage,"none",JSON.stringify(dims));
  assert.match(dims.bg,/255.*0.*255|color\(srgb 1 0 1\)/,JSON.stringify(dims));
  assert.equal(dims.border,"rgba(0, 0, 0, 0)",JSON.stringify(dims));
 }else{
  assert.notEqual(dims.bgImage,"none");
  await clock.screenshot({path:out+"/"+mode+"-"+style+"-"+width+"-"+sidebarWidth+".png",animations:"disabled"});
 }
 await page.close();
 console.log(mode,style,width,sidebarWidth,custom?"custom bg":dims);
 return dims;
}
try{
 const backgrounds=[];
 for(const mode of ["light","dark"])for(const style of styles){const d=await preview(style,mode);backgrounds.push(mode+":"+d.bgImage);}
 assert.equal(new Set(backgrounds).size,8,"all shells have distinct textures in light and dark mode");
 for(const style of styles)await preview(style,"light",390);
 for(const style of styles)await preview(style,"light",1440,200);
 await preview("digital","light",1440,276,true);
 await preview("lcd","dark",1440,276,true);
 // Real hydrated page: force the browser-local hour, independent of dark UI.
 for(const hour of [14,23]){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(h=>{const NativeDate=Date;const fixed=new NativeDate(2026,11,26,h,30,15).getTime();window.Date=class extends NativeDate{constructor(...args){if(args.length)super(...args);else super(fixed)}static now(){return fixed}}},hour);
  await page.route("**/*",r=>{const q=r.request(),u=new URL(q.url());return u.origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?r.continue():r.abort()});
  await page.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
  const clock=page.locator(".ij-clock-widget--digital").first();
  await clock.waitFor();
  const phase=hour===14?"day":"night";
  await page.waitForFunction(({phase,hour})=>[...document.querySelectorAll(".ij-clock-widget--digital")].some(e=>e.dataset.clockDay===phase&&e.querySelector(".ij-clock-body").getAttribute("aria-label")===hour+":30:15"),{phase,hour},{timeout:15000});
  const asset=await clock.locator(".ij-clock-sun-scene>img").getAttribute("src");
  assert.ok(asset.endsWith(hour===14?"voyage-balloon.webp":"night-star.webp"));
  await clock.screenshot({path:out+"/live-"+phase+".png",animations:"disabled"});
  await page.close();console.log("real local-time phase",phase,hour);
 }
 assert.deepEqual(errors,[]);
 console.log("PASS four full-shell clocks light/dark desktop/mobile/200px, unchanged geometry, custom backgrounds and borderless overrides");
}finally{await browser.close()}
