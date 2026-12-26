import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front="http://127.0.0.1:13471",candidate=process.env.ISLAND_CENTER_FRONT||"http://127.0.0.1:13476",admin="http://127.0.0.1:15173";
const item=(id,extra={})=>({id,slot:"top",...extra}),activity=item("dash-activity",{customTitle:"热力手账",cardBg:{mode:"color",color:"#b1e9c5",opacity:90},visibility:{mobile:false}}),rhythm=item("dash-rhythm");
const layouts={home:{left:[item("profile")],right:[],center:[item("center-home-welcome"),activity,rhythm,item("center-home-posts")]},dashboard:{left:[],right:[],center:[activity,rhythm]}};
const settings={theme:{siteTheme:"island-journal",defaultMode:"light"},island:{sidebarEnable:true,sidebarArrangement:"dual",collapseEmptySidebars:false},pageWidgets:{home:{left:[item("profile")],right:[item("tags")]}},islandPageWidgets:layouts};
const browser=await chromium.launch({channel:"chrome",headless:true});
const context=await browser.newContext({viewport:{width:1900,height:1000},reducedMotion:"reduce"});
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
try{
 for(const scope of ["home","dashboard"]){
  const full=await direct(scope,layouts[scope]),compact=await direct(scope,{left:[activity],right:[rhythm],center:scope==="home"?[item("center-home-posts")]:[]});
  assert.match(full,/class="ij-act-full"/);assert.match(full,/class="ij-rhythm-full"/);assert.doesNotMatch(full,/data-island-widget="dash-activity"/);
  assert.match(compact,/class="ij-act-compact"/);assert.match(compact,/class="ij-rhythm-compact"/);assert.doesNotMatch(compact,/data-island-center-module="dash-activity"/);
  const peak=html=>html.match(/高峰：周. [0-9]{2}:00（[0-9]+ 次）/)?.[0];assert.equal(peak(full),peak(compact));assert.ok(peak(full));
  assert.ok(full.includes("热力手账")&&compact.includes("热力手账")&&full.includes("#b1e9c5")&&compact.includes("#b1e9c5"));
  console.log(scope,"full to compact same peak",peak(full));
 }
 await page.goto(admin+"/appearance?tab=widgets");
 await page.getByRole("combobox",{name:"页面组件作用域"}).selectOption("home");
 await wait(async()=>{await root().waitFor({timeout:2000});return (await markers()).includes("dash-activity")},"initial real central preview");
 console.log("initial center",await markers());
 await page.getByRole("button",{name:"主栏模块",exact:true}).click();
 await page.getByRole("button",{name:"海岛昼夜潮汐 移至右栏",exact:true}).click();
 await page.waitForTimeout(4500); console.log("move diagnostic", JSON.stringify({widget:await page.locator('[data-studio-widget="dash-activity"]').count(),markers:await markers().catch(()=>[]),projection:posted.filter(x=>x.page==="home").at(-1)?.appearance.islandPageWidgets.home,frames:await page.locator("iframe.wsp-live-center").count(),errors})); await wait(async()=>await page.locator('[data-studio-widget="dash-activity"]').count()>0&&!(await markers()).includes("dash-activity"),"center to right");
 const last=()=>posted.filter(x=>x.page==="home").at(-1)?.appearance.islandPageWidgets.home;
 assert.equal(last().right.find(x=>x.id==="dash-activity")?.customTitle,"热力手账");assert.equal(last().right.find(x=>x.id==="dash-activity")?.cardBg.color,"#b1e9c5");
 await page.getByRole("button",{name:"关闭属性",exact:true}).click();
 const side=page.locator('[data-studio-widget="dash-activity"]');await side.scrollIntoViewIfNeeded();
 const box=await side.boundingBox();assert.ok(box);await page.mouse.move(box.x+20,box.y+20);await page.mouse.down();await page.mouse.move(box.x+30,box.y+30,{steps:5});
 const target=page.locator(".ws-center-drag-target");await target.waitFor({timeout:10000});const dst=await target.boundingBox();assert.ok(dst);await page.mouse.move(dst.x+dst.width/2,dst.y+dst.height/2,{steps:12});await page.mouse.move(dst.x+dst.width/2,dst.y+dst.height/2+1);await page.mouse.up();
 await wait(async()=>!(await page.locator('[data-studio-widget="dash-activity"]').count())&&(await markers()).includes("dash-activity"),"right to center");
 assert.equal(last().center.find(x=>x.id==="dash-activity")?.customTitle,"热力手账");
 await page.getByRole("button",{name:"关闭属性",exact:true}).click();
 await page.getByRole("button",{name:"主栏模块",exact:true}).click();
 const row=page.locator('[data-center-layout-item="dash-activity"]');
 await row.dragTo(page.locator('[data-center-layout-item="center-home-welcome"]'),{targetPosition:{x:10,y:3}});
 await wait(async()=>(await markers())[0]==="dash-activity","drag center list reorder");
 console.log("after drag",await markers());
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log("PASS home/dashboard native full and compact; side to center and central list actual drag, preserved settings and no writes");
}finally{await context.unrouteAll({behavior:"ignoreErrors"});await browser.close();}
