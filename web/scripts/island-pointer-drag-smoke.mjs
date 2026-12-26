import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front="http://127.0.0.1:13471",candidate=process.env.ISLAND_CENTER_FRONT||front,admin="http://127.0.0.1:15173";
const item=(id,extra={})=>({id,slot:"top",...extra}),activity=item("dash-activity",{customTitle:"热力手账",cardBg:{mode:"color",color:"#b1e9c5",opacity:90},visibility:{mobile:false}}),rhythm=item("dash-rhythm");
const layouts={home:{left:[item("profile")],right:[],center:[item("center-home-welcome"),activity,rhythm,item("center-home-posts")]},dashboard:{left:[],right:[],center:[activity,rhythm]}};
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
 await page.getByRole("combobox",{name:"页面组件作用域"}).selectOption("home");
 await page.waitForTimeout(3500);console.log("initial diagnostic",JSON.stringify({errors,requests:posted.length,measurements:await frame().locator("[data-island-center-module]").evaluateAll(els=>els.map(e=>({id:e.dataset.islandCenterModule,style:getComputedStyle(e).display,visibility:getComputedStyle(e).visibility,html:e.outerHTML.slice(0,230),children:Array.from(e.children).map(c=>[c.tagName,getComputedStyle(c).display,getComputedStyle(c).visibility,c.getBoundingClientRect().width,c.getBoundingClientRect().height])}))).catch(()=>[]),root:await root().count(),markers:await markers().catch(()=>[]),script:await frame().locator("script").first().textContent({timeout:2000}).then(x=>x.includes("center-module-boxes")).catch(()=>false),html:(await page.locator(".ws-studio").count())?null:(await page.locator("body").innerText()).slice(0,400)}));
 await wait(async()=>await box('dash-activity').count()===1,"native parent module box",10000);
 console.log("native boxes",await page.locator('[data-studio-center-box]').evaluateAll(els=>els.map(e=>({id:e.getAttribute('data-studio-center-box'),top:e.getBoundingClientRect().top,h:e.getBoundingClientRect().height}))));
 await box('dash-activity').scrollIntoViewIfNeeded();await box('center-home-welcome').scrollIntoViewIfNeeded();
 await start(box('dash-activity'));await drop(box('center-home-welcome'),.1);
 await wait(async()=> (await markers())[0]==='dash-activity',"direct center reorder");
 console.log('direct center reorder',await markers());
 await box('dash-activity').scrollIntoViewIfNeeded();await start(box('dash-activity'));
 const oldScroll=await viewport.evaluate(e=>e.scrollTop);await page.mouse.wheel(0,600);await page.waitForTimeout(300);const newScroll=await viewport.evaluate(e=>e.scrollTop);assert.ok(newScroll>oldScroll+100,JSON.stringify({oldScroll,newScroll}));
 await page.mouse.wheel(0,-600);await page.waitForTimeout(350);
 assert.equal(await viewport.getAttribute('data-pointer-dragging'),'true','drag survives wheel');
 await drop(columns('right'),.1);
 await wait(async()=>await page.locator('[data-studio-widget="dash-activity"]').count()>0&&!(await markers()).includes("dash-activity"),"center canvas to sidebar direct");
 console.log('wheel delta',newScroll-oldScroll,'center→right passed');
 const moved=[...last().left,...last().right].find(x=>x.id==='dash-activity');assert.equal(moved.customTitle,'热力手账');assert.equal(moved.cardBg.color,'#b1e9c5');assert.equal(moved.visibility.mobile,false);
 const side=page.locator('[data-studio-widget="dash-activity"]');await side.scrollIntoViewIfNeeded();await box('center-home-welcome').scrollIntoViewIfNeeded();await start(side);await drop(box('center-home-welcome'),.1);
 await wait(async()=>!(await page.locator('[data-studio-widget="dash-activity"]').count())&&(await markers())[0]==='dash-activity',"sidebar→native center direct");
 // Reusing the exact prior draft intentionally hits the in-memory preview cache.
 const selected=await point(box('dash-activity'),.15);await page.mouse.click(selected.x,selected.y);
 await wait(async()=>await page.getByLabel('组件标题').inputValue({timeout:1000})==='热力手账','reverse metadata and direct select',8000);
 console.log('right→center passed, same custom title after direct selection');
 await page.getByRole('button',{name:'关闭属性',exact:true}).click();
 await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await wait(async()=>Boolean(await page.evaluate(()=>document.fullscreenElement)), 'fullscreen');await page.getByLabel('预览视口尺寸').selectOption('2048x1152');
 await wait(async()=>await box('dash-rhythm').count()===1,'fullscreen boxes');await box('dash-activity').scrollIntoViewIfNeeded();
 await start(box('dash-activity'));const fsOld=await viewport.evaluate(e=>e.scrollTop);await page.mouse.wheel(0,500);await page.waitForTimeout(300);const fsNew=await viewport.evaluate(e=>e.scrollTop);assert.ok(fsNew>fsOld+100,JSON.stringify({fsOld,fsNew}));await page.mouse.wheel(0,-500);await page.waitForTimeout(300);await drop(columns('right'),.1);await wait(async()=>await page.locator('[data-studio-widget="dash-activity"]').count()>0,"fullscreen direct cross-column");console.log('fullscreen 2048x1152 wheel delta',fsNew-fsOld);
 await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();
 await page.getByRole('button',{name:'主栏模块',exact:true}).click();assert.equal(await page.locator('.ws-inspector [data-center-layout-item]').count(),0,'independent center list removed');
 await page.getByRole('button',{name:'列表编排',exact:true}).click();assert.equal(await page.locator('.pwm-board-three .pwm-col-shell').count(),3);
 const choose=page.getByRole('combobox',{name:'添加中央组件'});await choose.selectOption('dash-activity');await page.getByRole('button',{name:'添加到中央'}).click();assert.ok(await page.locator('.pwm-col-center [data-center-layout-item="dash-activity"]').count()===1);
 await page.getByRole('button',{name:'海岛昼夜潮汐 移除',exact:true}).click();assert.equal(await page.locator('.pwm-col-center [data-center-layout-item="dash-activity"]').count(),0);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log('PASS actual direct center reorder, both cross-column directions, mousewheel during drag, fullscreen scaled canvas, unified three-column list add/remove, no API writes');
}finally{await context.unrouteAll({behavior:"ignoreErrors"});await browser.close();}