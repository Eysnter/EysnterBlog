import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front="http://127.0.0.1:13471",candidate=process.env.ISLAND_CENTER_FRONT||front,admin="http://127.0.0.1:15173";
const item=(id,extra={})=>({id,slot:"top",...extra}),activity=item("dash-activity",{customTitle:"热力手账",cardBg:{mode:"color",color:"#b1e9c5",opacity:90},visibility:{mobile:false}}),rhythm=item("dash-rhythm");
const layouts={home:{left:[item("profile")],right:[],center:[item("center-home-welcome"),activity,rhythm,item("center-home-posts")]},dashboard:{left:[item("profile")],right:[],center:[item("center-dashboard-hero"),activity,rhythm]}};
const settings={theme:{siteTheme:"island-journal",defaultMode:"light"},island:{sidebarEnable:true,sidebarArrangement:"dual",collapseEmptySidebars:false},pageWidgets:{home:{left:[item("profile")],right:[item("tags")]}},islandPageWidgets:layouts};
const browser=await chromium.launch({channel:"chrome",headless:true});
const context=await browser.newContext({viewport:{width:1700,height:1000},reducedMotion:"reduce"});
const posted=[],writes=[],errors=[];
await context.route("**/*",async route=>{
 const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
 if(u.origin===front){
  if(path.startsWith("/_appearance-preview")){
   if(method==="POST"){posted.push(req.postDataJSON());try{return route.fulfill({response:await route.fetch({url:candidate+path+u.search,headers:{"content-type":"application/json",Origin:admin}})})}catch(e){console.log("preview fetch error",e.message);return route.abort();}}
   if(method==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":admin,"access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"Content-Type"}});
  }
  if(method==="GET"&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path)&&req.resourceType()!=="media")return route.fulfill({response:await route.fetch({url:candidate+path+u.search})});
  return route.abort();
 }
 if(u.origin!==admin)return route.abort();
 if(!path.includes("/api/v1/"))return method==="GET"?route.continue():route.abort();
 if(path.endsWith("/auth/refresh"))return route.fulfill({json:{access_token:"center-layout-test-only"}});
 if(method!=="GET"){writes.push(method+" "+path);return route.fulfill({status:405,json:{}});}
 return route.fulfill({json:path.endsWith("/users/me")?{id:17,username:"fixture",is_superuser:true,is_active:true}:path.endsWith("/site-config/appearance")?{settings}:{}});
});
async function direct(scope,layout){
 const res=await fetch(candidate+"/_appearance-preview/",{method:"POST",headers:{"Content-Type":"application/json",Origin:admin},body:JSON.stringify({page:scope,purpose:"design",siteTheme:"island-journal",mode:"light",viewport:"desktop",appearance:{...settings,islandPageWidgets:{[scope]:layout}}})});
 assert.equal(res.status,200);
 return (await res.json()).html;
}
const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
const root=()=>page.locator(".wsp-page-content[data-preview-status=ready]");
const frame=()=>page.locator("iframe.wsp-live-center:not([data-staging=true])").first().contentFrame();
const wait=async (fn,msg,timeout=30000)=>{let result;const until=Date.now()+timeout;while(Date.now()<until){try{result=await fn();if(result)return result;}catch{}await page.waitForTimeout(150)}throw Error(msg+" "+JSON.stringify(result))};
const markers=()=>frame().locator('[data-island-center-module]').evaluateAll(els=>els.map(e=>e.getAttribute("data-island-center-module")));
const box=id=>page.locator('[data-studio-center-box="'+id+'"]');
const viewport=page.locator('.ws-viewport');
const columns=col=>page.locator('[data-studio-column="'+col+'"]');
const point=async (el,ratio=.25)=>{const r=await el.boundingBox(),v=await viewport.boundingBox();assert.ok(r&&v);let x=Math.max(v.x+8,Math.min(r.x+r.width/2,v.x+v.width-8)),y=Math.max(v.y+8,Math.min(r.y+r.height*ratio,v.y+v.height-8));return {x,y}};
const start=async el=>{const p=await point(el);await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+12,p.y+8,{steps:6});await wait(async()=>await viewport.getAttribute('data-pointer-dragging')==='true','pointer start',5000);return p;};
const drop=async(el,ratio=.25)=>{const p=await point(el,ratio);await page.mouse.move(p.x,p.y,{steps:15});await page.waitForTimeout(180);await page.mouse.up();};
const last=()=>posted.filter(x=>x.page==="home").at(-1)?.appearance.islandPageWidgets.home;
try{
 await page.goto(admin+"/appearance?tab=widgets");
 await page.getByRole("combobox",{name:"页面组件作用域"}).selectOption("dashboard");
 await wait(async()=>await box("center-dashboard-hero").count()===1,"dashboard hero module");
 const hero=frame().locator('[data-center-card="dashboard-hero"]');await hero.scrollIntoViewIfNeeded();
 const r=await hero.boundingBox();assert.ok(r);await page.mouse.click(r.x+r.width/2,r.y+Math.min(25,r.height/2));
 await wait(async()=>await page.locator('[data-studio-selected-frame="dashboard-hero"]').count()===1,"complete selected hero parent rect",7000);
 const selected=page.locator('[data-studio-selected-frame="dashboard-hero"]');
 const boundsMatch=(a,b)=>a&&b&&Math.abs(a.x-b.x)<3&&Math.abs(a.y-b.y)<3&&Math.abs(a.width-b.width)<3&&Math.abs(a.height-b.height)<3;
 const mapped=async el=>{const f=await page.locator('iframe.wsp-live-center').first().boundingBox(),m=await el.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,w:innerWidth,h:innerHeight}});const sx=f.width/m.w,sy=f.height/m.h;return {x:f.x+m.x*sx,y:f.y+m.y*sy,width:m.width*sx,height:m.height*sy}};
 await wait(async()=>boundsMatch(await mapped(hero),await selected.boundingBox()),'selected hero frame follows current inspector layout',8000);console.log('hero boxes',await mapped(hero),await selected.boundingBox());
 const outline=await selected.evaluate(e=>{const s=getComputedStyle(e);return {border:s.borderTopWidth,style:s.borderTopStyle,color:s.borderTopColor,boxShadow:s.boxShadow}});assert.ok(outline.style==="solid"||outline.boxShadow.includes("inset"),JSON.stringify(outline));
 assert.equal(await page.locator('.ws-inspector [data-center-layout-item]').count(),0);
 await page.getByRole("button",{name:"关闭属性",exact:true}).click();
 const module=box("center-dashboard-hero");await module.scrollIntoViewIfNeeded();await module.hover();const grip=module.locator('.wsp-center-module-grip');assert.match(await grip.innerText(),/海岛观测站/);
 const p=await start(module);const ghost=page.locator(".ws-pointer-ghost");await ghost.waitFor({state:"visible",timeout:5000});assert.match(await ghost.innerText(),/海岛观测站/);const b=await ghost.boundingBox();assert.ok(b&&Math.abs(b.x-p.x)<150&&Math.abs(b.y-p.y)<150,JSON.stringify({p,b}));
 const oldTop=await viewport.evaluate(e=>e.scrollTop);await page.mouse.wheel(0,400);await page.waitForTimeout(150);assert.ok(await viewport.evaluate(e=>e.scrollTop)>oldTop+100);assert.match(await ghost.innerText(),/海岛观测站/);
 await page.keyboard.press("Escape");assert.equal(await ghost.count(),0);
 await page.getByRole("combobox",{name:"页面组件作用域"}).selectOption("home");await wait(async()=>await box("center-home-posts").count()===1,"home");
 const article=frame().locator('[data-center-card="home-post-card"]').first();await article.scrollIntoViewIfNeeded();let ar=await mapped(article);const view=await viewport.boundingBox();if(ar.y<view.y+5||ar.y>view.y+view.height-60){await viewport.evaluate((el,delta)=>el.scrollTop+=delta,ar.y-view.y-90);await page.waitForTimeout(150);ar=await mapped(article)}assert.ok(ar);await page.mouse.click(ar.x+ar.width/2,ar.y+Math.min(30,ar.height/2));
 const aid=await article.getAttribute("data-center-card-instance");assert.ok(aid);
 await wait(async()=>await page.locator('[data-studio-selected-frame="'+aid+'"]').count()===1,"selected individual article frame");
 assert.equal(await page.locator('[data-studio-selected-frame="center-home-posts"]').count(),0);
 await wait(async()=>boundsMatch(await mapped(article),await page.locator('[data-studio-selected-frame="'+aid+'"]').boundingBox()),'article frame follows current layout',8000);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log("PASS full four-sided dashboard and individual article selection outlines; visible named grip and pointer label; wheel drag; no writes");
}finally{await context.unrouteAll({behavior:"ignoreErrors"});await browser.close();}