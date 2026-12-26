import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const front='http://127.0.0.1:13471', candidate=process.env.ISLAND_TAG_FRONT||front, admin='http://127.0.0.1:15173';
const item=id=>({id,slot:'top'});
const layout={left:[item('tags')],right:[],center:[item('center-home-posts')]};
const settings={theme:{siteTheme:'island-journal',defaultMode:'light'},island:{sidebarEnable:true,sidebarArrangement:'dual',collapseEmptySidebars:false,showHudClock:false},islandPageWidgets:{home:layout},pageWidgets:{home:layout}};
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1700,height:1000},reducedMotion:'no-preference',extraHTTPHeaders:{DNT:'1'}});
const writes=[],errors=[];
const asset=path=>/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles|widget-data)\//.test(path);
const wait=async(fn,message,timeout=30000)=>{let result;const deadline=Date.now()+timeout;while(Date.now()<deadline){try{result=await fn();if(result)return result}catch{}await new Promise(r=>setTimeout(r,120))}throw Error(message+' '+JSON.stringify(result))};
const metrics=tag=>tag.evaluate(node=>({w:node.getBoundingClientRect().width,h:node.getBoundingClientRect().height,filter:getComputedStyle(node.firstElementChild).filter,transform:getComputedStyle(node.firstElementChild).transform}));
const near=(a,b)=>Math.abs(a-b)<0.75;
await context.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
 if(u.origin===front){
  if(path.startsWith('/_appearance-preview')){
   if(method==='POST')return route.fulfill({response:await route.fetch({url:candidate+path+u.search,headers:{'content-type':'application/json',Origin:admin}})});
   if(method==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':admin,'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'Content-Type'}});
  }
  if(method==='GET'&&(path==='/'||asset(path))&&req.resourceType()!=='media')return route.fulfill({response:await route.fetch({url:candidate+path+u.search})});
  return route.abort();
 }
 if(u.origin!==admin)return route.abort();
 if(!path.includes('/api/v1/'))return method==='GET'?route.continue():route.abort();
 if(path.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'island-tag-hover-test-only'}});
 if(method!=='GET'){writes.push(method+' '+path);return route.fulfill({status:405,json:{}})}
 return route.fulfill({json:path.endsWith('/users/me')?{id:17,username:'fixture',is_superuser:true,is_active:true}:path.endsWith('/site-config/appearance')?{settings}:{}});
});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
try {
 // Actual public homepage (if its user-configured sidebar displays tags).
 await page.goto(front+'/?siteTheme=island-journal',{waitUntil:'domcontentloaded'});
 const publicTag=page.locator('.ij-tag-cloud > .ij-sticker-tag').first();
 if(await publicTag.count()){
  await publicTag.scrollIntoViewIfNeeded();
  await page.mouse.move(20,20);await page.waitForTimeout(200);
  const before=await metrics(publicTag);
  await publicTag.hover();await wait(async()=>{const m=await metrics(publicTag);return m.filter.includes('saturate(1.25)')&&m.transform==='matrix(1, 0, 0, 1, 0, -2)'},'public settled tag hover style');
  const after=await metrics(publicTag);
  assert.ok(near(before.w,after.w)&&near(before.h,after.h),'public tag box changed');
  await page.mouse.move(5,5);await wait(async()=>(await metrics(publicTag)).filter===before.filter,'public hover cleared');
  console.log('Public tag CSS PASS',JSON.stringify({before,after}));
 }else console.log('Public layout hides tag wall; workbench uses explicit tag fixture');
 await page.goto(admin+'/appearance?tab=widgets');await page.locator('.ws-studio').waitFor();
 await page.locator('select[aria-label="页面组件作用域"]').selectOption('home');
 const host=page.locator('[data-studio-widget="tags"]');
 await host.waitFor();await host.scrollIntoViewIfNeeded();
 const iframe=page.locator('iframe[data-studio-widget-layer]');
 const frame=()=>iframe.first().contentFrame();
 const tag=()=>frame().locator('[data-studio-native-slot="tags"] .ij-tag-cloud > .ij-sticker-tag').first();
 await wait(async()=>await tag().isVisible(),'native tag wall');
 await page.mouse.move(5,5);await page.waitForTimeout(200);
 const before=await metrics(tag());
 const hit=async()=>{
  const r=await iframe.first().boundingBox();
  const v=await tag().evaluate(el=>{const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,w:innerWidth,h:innerHeight}});
  return {x:r.x+v.x*r.width/v.w,y:r.y+v.y*r.height/v.h};
 };
 const ij=await iframe.first().evaluate(el=>({pointerEvents:getComputedStyle(el).pointerEvents,credentialless:el.hasAttribute('credentialless'),sandbox:el.getAttribute('sandbox')}));
 assert.equal(ij.pointerEvents,'none');assert.equal(ij.credentialless,true);assert.ok(ij.sandbox.includes('allow-scripts'));assert.ok(!ij.sandbox.includes('allow-top-navigation'));
 const xy=await hit();await page.mouse.move(xy.x,xy.y);
 await wait(async()=>await tag().getAttribute('data-studio-tag-hover')!==null,'workbench pointer hover bridge');
 const after=await metrics(tag());assert.notEqual(after.filter,before.filter);assert.ok(near(before.w,after.w)&&near(before.h,after.h),'design tag box changed');
 assert.equal(await frame().locator('[data-studio-tag-hover]').count(),1);
 await page.mouse.move(5,5);await wait(async()=>await frame().locator('[data-studio-tag-hover]').count()===0,'leave clears tag hover');
 // Pointer remains on the parent selectable shell, not a link inside the frame.
 const original=page.url();const point=await hit();await page.mouse.click(point.x,point.y);
 await wait(async()=>await host.getAttribute('aria-pressed')==='true','select through native layer');
 assert.equal(page.url(),original);
 await host.scrollIntoViewIfNeeded();
 const r=await host.boundingBox();
 await page.mouse.move(r.x+r.width/2,r.y+Math.min(28,r.height/2));await page.mouse.down();
 await page.mouse.move(r.x+r.width/2+16,r.y+Math.min(28,r.height/2)+16,{steps:6});
 await wait(async()=>await page.locator('.ws-viewport').getAttribute('data-pointer-dragging')==='true','parent can drag tag widget');
 await page.keyboard.press('Escape');await page.mouse.up();
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log('Workbench tag hover, unchanged sizes, iframe safety, selection and drag PASS',JSON.stringify({before,after,ij}));
} finally {await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}
