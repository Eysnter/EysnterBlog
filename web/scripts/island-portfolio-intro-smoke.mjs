import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front=process.env.INTRO_FRONT||"http://127.0.0.1:13479",dir=process.env.INTRO_SCREENSHOTS||".local/island-intro-20261226";
const browser=await chromium.launch({channel:"chrome",headless:true});
const errors=[];
async function makePage(viewport,reducedMotion="no-preference"){
 const context=await browser.newContext({viewport,reducedMotion,deviceScaleFactor:1,extraHTTPHeaders:{DNT:"1"}});
 await context.route("**/*",route=>{const r=route.request(),u=new URL(r.url());return u.origin===front&&r.method()==="GET"&&r.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?route.continue():route.abort()});
 const p=await context.newPage();p.on("pageerror",e=>errors.push(e.message));return p;
}
const active=p=>p.waitForFunction(()=>document.documentElement.classList.contains("ij-portfolio-intro-active"));
const complete=p=>p.waitForFunction(()=>!document.documentElement.classList.contains("ij-portfolio-intro-active")&&document.querySelector("#island-portfolio-intro")?.classList.contains("is-complete"));
async function prefs(p){await p.locator("#ij-display-settings-switch").click();const panel=p.locator("#ij-display-settings-panel");await panel.waitFor();await panel.getByRole("tab",{name:"偏好",exact:true}).click();return panel;}
try{
 const page=await makePage({width:1440,height:900});
 await page.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});
 await active(page);
 await page.locator("#island-portfolio-intro.is-playing").waitFor();
 assert.equal(await page.locator(".ij-portfolio-intro__character").getAttribute("data-character-id"),"character-03");
 await page.waitForTimeout(3550);
 const first=await page.evaluate(()=>({phase:document.querySelector("#island-portfolio-intro").className,character:document.querySelector(".ij-portfolio-intro__character").naturalWidth,top:document.querySelector(".ij-portfolio-intro__scene--top").naturalWidth,bottom:document.querySelector(".ij-portfolio-intro__scene--bottom").naturalWidth,lock:getComputedStyle(document.documentElement).overflow,inert:document.querySelector("#island-swup-shell").inert}));
 console.log("first",first);assert.ok(first.character&&first.top&&first.bottom&&first.inert);assert.equal(first.lock,"hidden");
 await page.screenshot({path:dir+"/desktop-intro.png"});await complete(page);
 assert.equal(await page.locator("#island-swup-shell").evaluate(e=>e.inert),false);
 assert.equal(await page.evaluate(()=>sessionStorage.getItem("eysnter-island-portfolio-intro-seen-v1")),"1");
 await page.reload({waitUntil:"domcontentloaded"});await complete(page);
 const panel=await prefs(page);
 assert.equal(await panel.getByRole("group",{name:"开屏角色",exact:true}).locator("button").count(),5);
 assert.equal(await panel.getByRole("group",{name:"上半幅横幅",exact:true}).locator("button").count(),2);
 assert.equal(await panel.getByRole("group",{name:"下半幅横幅",exact:true}).locator("button").count(),2);
 await page.evaluate(async()=>{await Promise.all([...document.querySelectorAll(".ij-pref-intro-choice img")].map(i=>i.decode()));});
 assert.ok(await panel.locator(".ij-pref-intro-choice img").evaluateAll(imgs=>imgs.every(i=>i.naturalWidth>0)));
 await page.screenshot({path:dir+"/intro-settings.png",animations:"disabled"});
 await panel.getByRole("button",{name:"开屏角色：菲比",exact:true}).click();await active(page);
 await page.waitForFunction(()=>document.querySelector(".ij-portfolio-intro__character")?.getAttribute("data-character-id")==="character-original");
 await page.keyboard.press("Escape");await complete(page);await panel.waitFor({state:"visible"});
 await panel.getByRole("button",{name:"上半幅横幅：菲比",exact:true}).click();await active(page);await page.waitForFunction(()=>document.querySelector(".ij-portfolio-intro__scene--top")?.getAttribute("data-banner-id")==="original");await page.keyboard.press("Escape");await complete(page);
 await panel.getByRole("button",{name:"下半幅横幅：弗洛洛达妮娅菲比",exact:true}).click();await active(page);await page.waitForFunction(()=>document.querySelector(".ij-portfolio-intro__scene--bottom")?.getAttribute("data-banner-id")==="original");await page.keyboard.press("Escape");await complete(page);
 await panel.getByRole("switch",{name:"进入首页时播放"}).click();
 assert.equal(await panel.getByRole("switch",{name:"进入首页时播放"}).getAttribute("aria-checked"),"false");
 await page.reload({waitUntil:"domcontentloaded"});await complete(page);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("eysnter-island-display-v1")).entrance),false);
 const mobile=await makePage({width:390,height:844});await mobile.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});await active(mobile);await mobile.waitForFunction(()=>document.querySelector(".ij-portfolio-intro__scene--top")?.getAttribute("src")?.includes("mobile-top"));await mobile.waitForTimeout(3400);await mobile.screenshot({path:dir+"/mobile-intro.png"});assert.match(await mobile.locator(".ij-portfolio-intro__scene--bottom").getAttribute("src"),/mobile-bottom/);await mobile.keyboard.press("Escape");await complete(mobile);
 const reduced=await makePage({width:390,height:844},"reduce");await reduced.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});await complete(reduced);assert.equal(await reduced.locator("#island-swup-shell").evaluate(e=>e.inert),false);
 assert.equal(errors.length,0,JSON.stringify(errors));console.log("PASS: actual intro/first session/normal completion/skip/5+2+2 pickers/immediate preview/disabled persistence/mobile/reduced motion; no page errors");
}finally{await browser.close();}
