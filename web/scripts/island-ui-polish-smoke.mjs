import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front=process.env.OWN_FRONT||"http://127.0.0.1:13471",out=process.env.OWN_SCREENSHOTS||".local/island-own-ui-final-20261226";
const browser=await chromium.launch({channel:"chrome",headless:true}); const errors=[],issues=[];
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce",deviceScaleFactor:1,extraHTTPHeaders:{DNT:"1"}});
page.on("pageerror",e=>errors.push(e.message));
await page.route("**/*",r=>{const q=r.request();return new URL(q.url()).origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(?:mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(new URL(q.url()).pathname)?r.continue():r.abort()});
try{
 await page.goto(front+"/?siteTheme=island-journal",{waitUntil:"domcontentloaded"});await page.locator(".ij-hero-card--reference-glass").waitFor();await page.waitForTimeout(250);
 const icons=await page.locator(".ij-nav-group button").evaluateAll(nodes=>nodes.map(n=>n.querySelector("svg")?.innerHTML)); if(new Set(icons).size!==icons.length)issues.push("duplicate group icons");
 for(const label of ["简体中文","繁體中文","English","日本語"]){
  await page.setViewportSize({width:1440,height:900});await page.locator("#ij-display-settings-switch").click();const panel=page.locator("#ij-display-settings-panel");await panel.waitFor();await panel.getByRole("button",{name:label,exact:true}).click();await page.waitForTimeout(100);await page.keyboard.press("Escape");
  for(const w of [1920,1440,1366,1280,1250,1230,1210,1200,1199,1160,1159,1100,1024,768,390]){
   await page.setViewportSize({width:w,height:900});await page.waitForTimeout(60);
   const b=await page.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),n=r(".ij-nav-desktop"),h=r(".ij-header-bar"),a=r(".ij-header-actions"),l=r(".ij-brand");return {visible:n.width>0&&n.height>0,gap:a.x-n.right,left:n.x-l.right,center:Math.abs(n.x+n.width/2-h.x-h.width/2),overflow:document.documentElement.scrollWidth-innerWidth,brand:l.right,actions:a.x,sidebar:document.querySelector(".ij-widget-card")?.getBoundingClientRect().width}});
   if(b.visible&&(b.gap<3||b.left<3||b.center>2)||b.overflow>1||b.brand>b.actions)issues.push(label+" "+w+" "+JSON.stringify(b));
  }
 }
 await page.setViewportSize({width:1440,height:900}); await page.locator("#ij-display-settings-switch").click();const panel=page.locator("#ij-display-settings-panel");await panel.getByRole("button",{name:"简体中文",exact:true}).click();await page.keyboard.press("Escape");await page.waitForTimeout(250);
 await page.screenshot({path:out+"/polish-home.png",animations:"disabled"});await page.locator(".ij-nav-group button").first().click();await page.screenshot({path:out+"/polish-menu.png",animations:"disabled"});await page.keyboard.press("Escape");
 await page.locator("#ij-display-settings-switch").click();await page.screenshot({path:out+"/polish-settings.png",animations:"disabled"});await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);const box=await panel.boundingBox();if(!box||box.x<0||box.x+box.width>390)issues.push("mobile panel overflow");await page.screenshot({path:out+"/polish-mobile.png",animations:"disabled"});await page.keyboard.press("Escape");
 assert.equal(errors.length,0,errors.join("\n"));assert.equal(issues.length,0,issues.join("\n"));console.log("PASS 4 languages across 15 widths, group icons, mobile panel, no page error");
}finally{await browser.close()}