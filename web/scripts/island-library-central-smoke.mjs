import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front="http://127.0.0.1:13471",admin="http://127.0.0.1:15173";
const item=id=>({id,slot:"top"});
const settings={theme:{siteTheme:"island-journal",defaultMode:"light"},island:{sidebarEnable:true,sidebarArrangement:"dual",collapseEmptySidebars:false},pageWidgets:{home:{left:[item("profile")],right:[]}},islandPageWidgets:{home:{left:[item("profile")],right:[item("dash-rhythm")],center:[item("center-home-welcome"),item("center-home-posts")]}}};
const browser=await chromium.launch({channel:"chrome",headless:true});
const ctx=await browser.newContext({viewport:{width:1700,height:1000},reducedMotion:"reduce"});
const posted=[],writes=[],errors=[];
await ctx.route("**/*",async route=>{
 const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
 if(u.origin===front){
  if(path.startsWith("/_appearance-preview")){
   if(method==="POST"){posted.push(req.postDataJSON());return route.continue()}
   if(method==="OPTIONS")return route.continue();
  }
  if(method==="GET"&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path)&&req.resourceType()!=="media")return route.continue();
  return route.abort();
 }
 if(u.origin!==admin)return route.abort();
 if(!path.includes("/api/v1/"))return method==="GET"?route.continue():route.abort();
 if(path.endsWith("/auth/refresh"))return route.fulfill({json:{access_token:"library-test-only"}});
 if(method!=="GET"){writes.push(method+" "+path);return route.fulfill({status:405,json:{}});}
 return route.fulfill({json:path.endsWith("/users/me")?{id:17,username:"fixture",is_superuser:true,is_active:true}:path.endsWith("/site-config/appearance")?{settings}:{}});
});
const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));
const wait=async(fn,msg,timeout=20000)=>{let result;const until=Date.now()+timeout;while(Date.now()<until){try{result=await fn();if(result)return result}catch{}await page.waitForTimeout(150)}throw Error(msg+" "+JSON.stringify(result));};
const library=()=>page.locator('.ws-library');
const row=id=>library().locator('[data-library-widget="'+id+'"]');
const last=()=>posted.filter(x=>x.page==="home").at(-1)?.appearance.islandPageWidgets.home;
try{
 await page.goto(admin+"/appearance?tab=widgets");
 await page.getByRole("combobox",{name:"页面组件作用域"}).selectOption("home");
 await wait(()=>page.locator(".wsp-page-content[data-preview-status=ready]").count(),"preview ready");
 await page.getByRole("button",{name:"组件库",exact:true}).click();
 await library().waitFor();
 const colors=await library().locator('[data-library-origin] .ws-swatch-icon').evaluateAll(els=>Object.fromEntries(els.map(el=>[el.getAttribute("data-widget-origin"),getComputedStyle(el).color])));
 assert.ok(["global","home","friends","circle","music","skills","dashboard"].every(x=>colors[x]),JSON.stringify(colors));
 assert.equal(new Set(Object.values(colors)).size,Object.keys(colors).length);
 console.log("Unique source colors",colors);
 const friendColors=await library().locator('[data-library-origin="friends"] .ws-swatch-icon').evaluateAll(els=>[...new Set(els.map(el=>getComputedStyle(el).color))]);
 assert.equal(friendColors.length,1);
 await page.getByRole("button",{name:"中央组件",exact:true}).click();
 assert.equal(await page.getByRole("combobox",{name:"添加到栏位"}).inputValue(),"center");
 assert.equal(await row("center-home-featured").getAttribute("data-library-status"),"available");
 assert.equal(await row("center-home-welcome").getAttribute("data-library-status"),"added");
 assert.equal(await row("dash-rhythm").count(),1);
 assert.match(await row("dash-rhythm").innerText(),/已在右栏/);
 await library().getByRole("button",{name:/其他页面可用/}).click();
 assert.ok(await library().locator('[data-unavailable-widget="center-dashboard-hero"]').count());
 await row("center-home-featured").click();
 await wait(()=>last()?.center?.some(x=>x.id==="center-home-featured"),"library added center");
 await wait(()=>page.locator('[data-studio-center-box="center-home-featured"]').count(),"native center carousel rendered");
 assert.equal(last().center.filter(x=>x.id==="center-home-featured").length,1);
 assert.ok(![...last().left,...last().right].some(x=>x.id==="center-home-featured"));
 await page.getByRole("button",{name:"组件库",exact:true}).click();
 await page.getByRole("button",{name:"已添加",exact:true}).click();
 assert.equal(await row("center-home-featured").getAttribute("data-library-status"),"added");
 assert.match(await row("center-home-featured").textContent(),/已在中央栏/);
 await row("center-home-featured").click();
 await wait(()=>page.locator(".ws-inspector").isVisible(),"locate opens inspector");
 assert.equal(last().center.filter(x=>x.id==="center-home-featured").length,1);
 await page.getByRole("button",{name:"列表编排",exact:true}).click();
 const card=page.locator('.pwm-col-center [data-center-layout-item="center-home-featured"]');
 assert.ok(await card.count());
 const listColor=await card.locator('[data-widget-origin]').evaluate(el=>getComputedStyle(el).color);
 assert.equal(listColor,colors.home);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log("PASS center library filter, dedup portable, correct source colors, actual add/locate and list color, no writes");
}finally{await ctx.unrouteAll({behavior:"ignoreErrors"});await browser.close();}