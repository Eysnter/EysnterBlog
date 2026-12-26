import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front=process.env.ISLAND_CONFIG_FRONT||"http://127.0.0.1:13476";
const browser=await chromium.launch({channel:"chrome",headless:true});
const island={
 pageWidthDual:1520,pageWidthSingle:1140,pageWidthSolo:940,sidebarLeftWidth:240,sidebarRightWidth:300,columnGap:28,articleMaxWidth:680,
 sidebarEnable:true,sidebarArrangement:"dual",sidebarSide:"left",listMode:"list-right",pageSize:6,showCategoryBar:false,
 centerCardBackgrounds:{"home-post-card":{mode:"color",color:"#00ff00",opacity:100}},
 dashboardSections:[{id:"trend",visible:false}],
 fonts:{cjkPreset:"default",latinPreset:"default",monoPreset:"default",headingPreset:"inherit",baseFontSize:19,cardTitleSize:25,headingWeight:700,articleLineHeight:2.05,codeFontSize:17}
};
const layout={pageWidthDual:88,sidebarWidth:17,articleMaxWidth:810,listMode:"grid",pageSize:10,showCategoryBar:true,centerCardBackgrounds:{"home-post-card":{mode:"color",color:"#ff0000",opacity:100}},dashboardSections:[{id:"trend",visible:true}]};
const fonts={cjkPreset:"default",latinPreset:"default",monoPreset:"default",headingPreset:"inherit",baseFontSize:16,cardTitleSize:20,articleLineHeight:1.75,codeFontSize:14,headingWeight:800};
async function preview(theme,scope){
 const response=await fetch(front+"/_appearance-preview/",{method:"POST",headers:{"Content-Type":"application/json",Origin:"http://127.0.0.1:15173"},body:JSON.stringify({page:scope,purpose:"design",mode:"light",siteTheme:theme,viewport:"desktop",appearance:{theme:{siteTheme:theme},layout,fonts,island,sidebar:{enable:true,arrangement:"dual",side:"left"}}})});
 assert.equal(response.status,200,scope+" "+theme);
 const {html}=await response.json();assert.ok(theme==='island-journal'?html.includes('data-site-theme="island-journal"'):!html.includes('data-site-theme="island-journal"'));
 const page=await browser.newPage({viewport:{width:1920,height:1000},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 const target=front+"/__theme-isolation-test/";
 await page.route("**/*",r=>{const q=r.request();if(q.url()===target)return r.fulfill({contentType:"text/html; charset=utf-8",body:html});return new URL(q.url()).origin===front&&q.method()==="GET"&&q.resourceType()!=="media"&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(new URL(q.url()).pathname)?r.continue():r.abort()});
 await page.goto(target,{waitUntil:"domcontentloaded"});return page;
}
try{
 const ip=await preview("island-journal","home");
 const card=ip.locator('[data-center-card="home-post-card"]').first();await card.waitFor();
 let style=await card.evaluate(el=>({bg:getComputedStyle(el).getPropertyValue("--wbg-color").trim(),title:getComputedStyle(el.querySelector(".ij-post-title")).fontSize,weight:getComputedStyle(el.querySelector(".ij-post-title")).fontWeight,background:getComputedStyle(el).backgroundColor}));
 console.log("Island home",style);assert.equal(style.bg,"#00ff00");assert.equal(style.title,"25px");assert.equal(style.weight,"700");
 assert.equal(await ip.locator("html").getAttribute("data-ij-list"),"list-right");assert.equal(await ip.getByText(/全部本页/).count(),0,"Island category toggle must not read Shirone");
 await ip.screenshot({path:".local/island-config-isolated-final/island-home.png",animations:"disabled"});await ip.close();
 const sp=await preview("shirone","home");const sc=sp.locator('[data-center-card="home-post-card"]').first();await sc.waitFor();assert.equal(await sc.evaluate(el=>getComputedStyle(el).getPropertyValue("--wbg-color").trim()),"#ff0000");await sp.close();
 const ap=await preview("island-journal","post");const prose=ap.locator(".ij-prose").first();await prose.waitFor();
 const reading=await prose.evaluate(el=>({size:getComputedStyle(el).fontSize,line:getComputedStyle(el).lineHeight,width:el.getBoundingClientRect().width}));
 console.log("Island post",reading);assert.equal(reading.size,"19px");assert.ok(Math.abs(parseFloat(reading.line)-38.95)<.2);await ap.screenshot({path:".local/island-config-isolated-final/island-post.png",animations:"disabled"});await ap.close();
 const dp=await preview("island-journal","dashboard");assert.equal(await dp.locator('[data-center-card="dashboard-trend"]').count(),0);await dp.close();
 console.log("PASS real isolated theme drafts: Island green card / Shirone red card, native title & body typography and dashboard section visibility");
}finally{await browser.close()}