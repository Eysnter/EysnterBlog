import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front=process.env.OWN_FRONT||"http://127.0.0.1:13479",out=process.env.OWN_SCREENSHOTS||".local/island-own-ui-20261226";
const browser=await chromium.launch({channel:"chrome",headless:true});const errors=[];
async function pageFor(width,height=900){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:"reduce",deviceScaleFactor:1,extraHTTPHeaders:{DNT:"1"}});
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{const q=route.request(),u=new URL(q.url());return u.origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(?:mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?route.continue():route.abort()});
 await page.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});await page.locator(".ij-hero-card--reference-glass").waitFor();
 return page;
}
async function bounds(page){return page.evaluate(()=>{const rect=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right}};return {viewport:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,header:rect(".ij-header-bar"),brand:rect(".ij-brand"),nav:rect(".ij-nav-desktop"),actions:rect(".ij-header-actions"),stage:rect(".ij-stage"),sidebar:rect(".ij-widget-card"),hero:rect(".ij-hero-card")}})}
function checkNav(b,width){
 assert.ok(b.scrollWidth<=width+1,"document overflow "+JSON.stringify(b));if(width>=1024){
  assert.ok(Math.abs((b.nav.x+b.nav.w/2)-(b.header.x+b.header.w/2))<=2,"center navigation drift "+JSON.stringify(b));
  assert.ok(b.brand.right<=b.nav.x+1&&b.nav.right<=b.actions.x+1,"overlapping desktop navbar "+JSON.stringify(b));}
 assert.ok(b.header.x>=-1&&b.header.right<=width+1);console.log("geometry",width,JSON.stringify(b));
}
try{
 const page=await pageFor(1920,980);
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll(".ij-wp-sticker img,.ij-wp-reference-decor img")].map(i=>i.decode().catch(()=>{})))});
 const original=await page.evaluate(()=>({wallpaper:document.querySelector(".ij-wp-slide.is-active")?.getAttribute("style"),stickers:[...document.querySelectorAll(".ij-wp-sticker img")].map(i=>i.getAttribute("src")),ownDecor:[...document.querySelectorAll(".ij-wp-reference-decor img")].map(i=>i.getAttribute("src")),card:getComputedStyle(document.querySelector(".ij-hero-card"),"::before").borderRadius,lang:document.documentElement.lang,font:document.documentElement.dataset.ijFont}));
 assert.ok(original.wallpaper.includes("wallpaper-30.webp"));assert.equal(original.stickers.length,6);assert.ok(original.stickers.every(x=>x.startsWith("/images/island-stickers/")));assert.ok(original.ownDecor.every(x=>x.startsWith("/images/island-stickers/")));assert.equal(original.lang,"zh-CN");
 let b=await bounds(page);checkNav(b,1920);assert.ok(Math.abs(b.sidebar.w-268)<1);
 await page.screenshot({path:out+"/own-home.png",animations:"disabled"});await page.locator("#ij-display-settings-switch").click();const panel=page.locator("#ij-display-settings-panel");await panel.waitFor();await page.screenshot({path:out+"/own-settings.png",animations:"disabled"});
 const originalTime=await page.evaluate(()=>performance.timeOrigin);
 for(const [label,lang,homePattern] of [["English","en",/Home/i],["日本語","ja",/ホーム/],["繁體中文","zh-TW",/首頁|主頁/],["简体中文","zh-CN",/首页|主页/]]){
  await panel.getByRole("button",{name:label,exact:true}).click();await page.waitForFunction(lang=>document.documentElement.lang===lang,lang);
  const navText=await page.locator(".ij-nav-desktop").innerText();console.log(lang,navText.slice(0,220));assert.match(navText,homePattern);
  assert.equal(await page.evaluate(()=>performance.timeOrigin),originalTime);
  checkNav(await bounds(page),1920);
  if(lang==="en")await page.screenshot({path:out+"/own-english.png",animations:"disabled"});
 }
 await panel.getByRole("button",{name:"English",exact:true}).click();await page.reload({waitUntil:"domcontentloaded"});await page.waitForFunction(()=>document.documentElement.lang==="en");assert.match(await page.locator(".ij-nav-desktop").innerText(),/Home/);
 for(const width of [1440,1280,1200,1100,1024,390]){await page.setViewportSize({width,height:900});await page.waitForTimeout(240);checkNav(await bounds(page),width);}
 const mobile=await pageFor(390,844);await mobile.locator("#ij-display-settings-switch").click();await mobile.locator("#ij-display-settings-panel").waitFor();const box=await mobile.locator("#ij-display-settings-panel").boundingBox();assert.ok(box.x>=0&&box.x+box.width<=390);await mobile.screenshot({path:out+"/own-mobile.png",animations:"disabled"});
 assert.equal(errors.length,0,JSON.stringify(errors));console.log("PASS original UI, centered header, 4 live languages with reload persistence and mobile");
}finally{await browser.close()}
