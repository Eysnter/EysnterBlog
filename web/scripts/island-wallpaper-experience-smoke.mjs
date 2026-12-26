import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front=process.env.ISLAND_WALLPAPER_FRONT||"http://127.0.0.1:13479";
const dir=process.env.ISLAND_WALLPAPER_SCREENSHOTS||".local/island-wallpaper-final-20261226";
const browser=await chromium.launch({channel:"chrome",headless:true});
const wallpaperRequests=new Set();
try {
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{const r=route.request(),u=new URL(r.url());if(u.hostname==="t.alcy.cc"&&r.resourceType()==="image"){wallpaperRequests.add(r.url());return route.fulfill({path:"src/assets/images/banner/desktop/1.webp",contentType:"image/webp"})}return u.origin===front&&r.method()==="GET"&&r.resourceType()!=="media"&&!/\.(?:mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?route.continue():route.abort()});
 await page.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
 await page.locator(".ij-wp-hero").waitFor({timeout:12000});
 const toggle=page.locator(".ij-wp-pure-toggle");
 await toggle.waitFor({timeout:12000});
 await page.waitForTimeout(1000);
 console.log(await page.evaluate(()=>({wallpaper:document.documentElement.dataset.ijWallpaper,stickers:[...document.querySelectorAll(".ij-wp-sticker img")].map(i=>[i.getAttribute("src"),i.naturalWidth]),heroCard:getComputedStyle(document.querySelector(".ij-hero-card")).backgroundColor,icons:document.querySelectorAll(".ij-hero-social-tag svg").length})));
 assert.equal(await page.locator(".ij-hero-card--aemeath").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(255, 251, 239)","Aemeath postcard should be warm cream in light mode");
 assert.ok(wallpaperRequests.size<=2,"must not fetch all four wallpapers before the carousel advances");
 await page.screenshot({path:dir+"/homepage.png",animations:"disabled"});
 const before=await page.evaluate(()=>({w:document.querySelector(".ij-widget-card")?.getBoundingClientRect().width,header:getComputedStyle(document.querySelector(".ij-header-shell")).visibility}));
 await toggle.click();
 await page.waitForFunction(()=>document.documentElement.classList.contains("ij-wallpaper-pure"));
 await page.waitForTimeout(650);
 const pure=await page.evaluate(()=>({header:getComputedStyle(document.querySelector(".ij-header-shell")).visibility,card:getComputedStyle(document.querySelector(".ij-wp-center")).display,stickers:getComputedStyle(document.querySelector(".ij-wp-stickers")).display,overflow:getComputedStyle(document.documentElement).overflow,hero:document.querySelector(".ij-wp-hero").getBoundingClientRect().toJSON()}));
 console.log("pure",pure);
 assert.equal(pure.header,"hidden");assert.equal(pure.card,"none");assert.equal(pure.stickers,"none");assert.equal(pure.overflow,"hidden");
 assert.ok(pure.hero.height>=899&&pure.hero.width>=1439&&pure.hero.top===0);
 await page.screenshot({path:dir+"/pure.png",animations:"disabled"});
 await page.keyboard.press("Escape");
 await page.waitForFunction(()=>!document.documentElement.classList.contains("ij-wallpaper-pure"));
 await page.waitForTimeout(650);
 const after=await page.evaluate(()=>({w:document.querySelector(".ij-widget-card")?.getBoundingClientRect().width,header:getComputedStyle(document.querySelector(".ij-header-shell")).visibility}));
 assert.deepEqual(before,after);
 const slide=page.locator(".ij-wp-slide.is-active");const first=await slide.getAttribute("style");
 const next=page.locator(".ij-wp-tool-btn");if(await next.count()){await next.click();await page.waitForFunction(x=>document.querySelector(".ij-wp-slide.is-active")?.getAttribute("style")!==x,first);assert.ok(await page.locator(".ij-wp-slide").count()<=2);console.log("PASS: next wallpaper decoded, switched with no more than two layers");}
 const sticker=page.locator(".ij-wp-sticker").first(); const bounds=await sticker.boundingBox();
 if(bounds){await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.down();await page.mouse.move(1,1,{steps:8});await page.mouse.up();const b=await sticker.boundingBox();assert.ok(b.x>=-1&&b.y>=-1)}
 console.log("PASS: pure mode hides foreground/navigation, Escape restores, card width unchanged, drag bounded",JSON.stringify({before,after,errors}));
 assert.equal(errors.length,0);
} finally {await browser.close()}
