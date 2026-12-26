import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const front=process.env.CHAT_TEST_FRONT||"http://127.0.0.1:13487";
const original=process.env.CHAT_ORIGINAL_FRONT||"http://127.0.0.1:13471";
const admin="http://127.0.0.1:15173";
const browser=await chromium.launch({channel:"chrome",headless:true});
const errors=[];
async function verifyNavigation(siteTheme,device){
 const ctx=await browser.newContext({viewport:device==="desktop"?{width:1600,height:900}:{width:390,height:844},reducedMotion:"reduce",extraHTTPHeaders:{DNT:"1"}});
 const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
 await ctx.route("**/*",async r=>{const q=r.request(),u=new URL(q.url());if(q.method()!=="GET"||q.resourceType()==="media")return r.abort();if(u.origin===front)return r.continue();if(u.origin===original&&/^\/(?:_astro|images|fonts|assets|shell-styles|media\/assets)\//.test(u.pathname))return r.fulfill({response:await r.fetch({url:front+u.pathname+u.search})});return r.abort()});
 try{
  await p.goto(front+"/?siteTheme="+siteTheme,{waitUntil:"domcontentloaded"});
  const island=siteTheme==="island-journal";
  if(island)await p.locator(".ij-header-shell").waitFor();else await p.locator(".top-app-bar__nav").waitFor({state:"attached"});
  const before=await p.evaluate(()=>performance.timeOrigin);
  if(device==="desktop"){
   if(island){
    const group=p.locator(".ij-nav-desktop .ij-nav-group > button");for(let i=0;i<await group.count();i++){await group.nth(i).click();if(await p.locator(".ij-nav-desktop a[href='/chat/']").count())break;}
   }else{
    const group=p.locator("[data-nav-group]").filter({has:p.locator("a[href='/chat/']")});await group.locator("button").click();
   }
  }else if(island){
   await p.getByRole("button",{name:"打开岛屿便携导航"}).click();
  }else{
   await p.locator("#nav-drawer-switch").click();
   const groups=p.locator(".site-drawer__group-head");for(let i=0;i<await groups.count();i++){await groups.nth(i).click();if(await p.locator(".site-drawer a[href='/chat/']").count())break;}
  }
  const link=p.locator("a[href='/chat/']").filter({visible:true}).first();
  await link.waitFor({timeout:12000});assert.equal(await link.getAttribute("data-no-swup"),"true");await link.click();
  await p.locator("html[data-chat-app='true']").waitFor({timeout:12000});
  assert.equal(new URL(p.url()).pathname,"/chat/");assert.notEqual(await p.evaluate(()=>performance.timeOrigin),before);
  assert.equal(await p.locator("#main-grid,#island-swup-shell").count(),0);
  assert.equal(await p.locator("html[data-site-theme]").count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  console.log(siteTheme,device,"independent full document route",p.url());
 }finally{await ctx.close()}
}
async function verifyOverview(theme){
 const item={id:"chat-overview",slot:"top",customTitle:"聊天室预览夹具"};
 const layout={left:[item],right:[],clockPlacementVersion:1};
 const response=await fetch(front+"/_appearance-preview/",{method:"POST",headers:{"Content-Type":"application/json",Origin:admin},body:JSON.stringify({page:"home",mode:"light",purpose:"design",siteTheme:theme,viewport:"desktop",appearance:{theme:{siteTheme:theme},island:{sidebarEnable:true,sidebarArrangement:"dual"},sidebar:{enable:true,arrangement:"dual"},pageWidgets:{home:layout},islandPageWidgets:{home:layout}}})});
 assert.equal(response.status,200);const html=(await response.json()).html;
 assert.match(html,/data-design-widget="chat-overview"/);
 assert.match(html,/data-chat-overview="open"/);
 assert.match(html,/设计示例/);
 assert.match(html,/href="\/chat\/"[^>]*data-no-swup/);
 console.log(theme,"public-only synthetic optional sidebar fixture passed");
}
try{
 for(const theme of ["shirone","island-journal"]){await verifyNavigation(theme,"desktop");await verifyNavigation(theme,"mobile");await verifyOverview(theme)}
 assert.deepEqual(errors,[]);
 const response=await fetch(front+"/chat/");
 assert.equal(response.status,200);assert.match(response.headers.get("cache-control")||"",/no-store/);
 console.log("PASS both themes desktop/mobile navigation; independent route & synthetic overview; no data writes");
}finally{await browser.close()}
