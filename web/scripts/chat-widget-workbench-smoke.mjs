import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const original="http://127.0.0.1:13471",candidate=process.env.CHAT_TEST_FRONT||"http://127.0.0.1:13487",admin="http://127.0.0.1:15173";
const item={id:"chat-overview",slot:"top",customTitle:"公开概览夹具"};
const layout={left:[item],right:[],clockPlacementVersion:1};
const settings={theme:{siteTheme:"island-journal",defaultMode:"light",wallpaperMode:"none"},island:{sidebarEnable:true,sidebarArrangement:"dual",wallpaperStyle:"none"},sidebar:{enable:true,arrangement:"dual"},pageWidgets:{home:layout},islandPageWidgets:{home:layout}};
const browser=await chromium.launch({channel:"chrome",headless:true});
const context=await browser.newContext({viewport:{width:1700,height:1000},reducedMotion:"reduce"});
const posted=[],writes=[],errors=[];
await context.route("**/*",async r=>{
 const req=r.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
 if(u.origin===original){
  if(path.startsWith("/_appearance-preview/")){
   if(method==="POST"){posted.push(req.postDataJSON());return r.fulfill({response:await r.fetch({url:candidate+path+u.search,headers:{"content-type":"application/json",Origin:admin}})})}
   if(method==="OPTIONS")return r.fulfill({status:204,headers:{"access-control-allow-origin":admin,"access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"Content-Type"}});
  }
  if(method==="GET"&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path)&&req.resourceType()!=="media")return r.fulfill({response:await r.fetch({url:candidate+path+u.search})});
  return r.abort();
 }
 if(u.origin!==admin)return r.abort();
 if(!path.includes("/api/v1/"))return method==="GET"?r.continue():r.abort();
 if(path.endsWith("/auth/refresh"))return r.fulfill({json:{access_token:"chat-widget-test-only"}});
 if(method!=="GET"){writes.push(method+" "+path);return r.fulfill({status:405,json:{}})}
 return r.fulfill({json:path.endsWith("/users/me")?{id:17,username:"fixture",is_superuser:true,is_active:true}:path.endsWith("/site-config/appearance")?{settings}:{}});
});
const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
try{
 for(const theme of ["island-journal","shirone"]){
  await page.goto(admin+"/appearance?tab=widgets&theme="+theme);
  await page.locator(".ws-studio").waitFor();
  await page.getByRole("combobox",{name:"页面组件作用域"}).selectOption("home");
  await page.locator('[data-studio-widget="chat-overview"]').waitFor();
  const iframe=page.locator("iframe[data-studio-widget-layer]").first();await iframe.waitFor({timeout:20000});
  const card=iframe.contentFrame().locator('[data-studio-native-slot="chat-overview"] [data-chat-overview="open"]');
  await card.waitFor({timeout:30000});
  const text=await card.innerText();
  assert.match(text,/设计示例/);assert.match(text,/3/);assert.match(text,/公开房间/);assert.match(text,/公开概览夹具/);
  const frameProps=await iframe.evaluate(e=>({sandbox:e.getAttribute("sandbox"),credentialless:e.credentialless,referrer:e.referrerPolicy}));
  assert.equal(frameProps.sandbox,"allow-scripts");assert.equal(frameProps.credentialless,true);assert.equal(frameProps.referrer,"no-referrer");
  const recent=posted.filter(x=>x.page==="home").at(-1);assert.equal(recent.siteTheme,theme);
  const links=await card.locator("a").evaluateAll(es=>es.map(e=>e.getAttribute("href")));assert.ok(links.every(h=>!h||h.startsWith("about:")||h==="#"),"design preview must not activate real navigation");
  console.log(theme,JSON.stringify({text,frameProps,links}));
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log("PASS real two-theme credentialless workbench fixture with synthetic room count only; no data writes");
}finally{await context.unrouteAll({behavior:"ignoreErrors"});await browser.close()}
