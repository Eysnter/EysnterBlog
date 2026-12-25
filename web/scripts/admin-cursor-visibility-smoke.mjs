import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base=process.env.ADMIN_CURSOR_URL||'http://127.0.0.1:15173';
const browser=await chromium.launch({channel:'chrome',headless:true});
const writes=[],errors=[];
async function context(extras, mobile=false, failRuntime=false){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1500,height:900},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  const cfg={id:1,site_name:'Cursor fixture',site_signature:'Isolated cursor test',profile_image:'/images/default-profile.png',appearance_settings:{adminUi:{layoutMode:'cozy'},...(extras?{extras}:{})}};
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/\/$/,'');
    if(u.origin!==base||req.resourceType()==='media'||/\.(?:mp3|wav|ogg|flac|mp4|m4a)$/i.test(p))return route.abort();
    if(failRuntime&&p.endsWith('/cursors/chunyun/runtime.mjs'))return route.abort();
    if(!p.startsWith('/api/'))return route.continue();
    if(p.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'isolated-cursor-fixture'}});
    if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(req.method()+' '+p);return route.fulfill({status:405,json:{detail:'Fixture denies writes'}});}
    let data={};
    if(p.endsWith('/users/me'))data={id:17,username:'fixture',is_superuser:true,is_active:true};
    else if(p.endsWith('/site-config/public')||p.endsWith('/site-config/active'))data=cfg;
    else if(p.endsWith('/site-config/appearance'))data={settings:cfg.appearance_settings};
    else if(p.endsWith('/md-files'))data={total:0,files:[]};
    else if(p.endsWith('/diaries'))data={total:0,diaries:[]};
    else if(p.endsWith('/links'))data=[];
    else if(p.endsWith('/visit-analytics/summary'))data={enabled:false,trend:[]};
    return route.fulfill({json:data});
  });
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));return {ctx,page};
}
const layer='.cozy-cursor-layer';
async function readPointer(page,selector){
  const element=page.locator(selector).first();
  await element.waitFor({state:'visible',timeout:15000});
  await element.hover();
  await page.waitForTimeout(100);
  return page.evaluate(sel=>{
    const el=document.querySelector(sel),layer=document.querySelector('.cozy-cursor-layer'),ring=layer?.querySelector('.cozy-cursor-ring');
    return {cursor:getComputedStyle(el).cursor.replace(/url\([^)]*\)/,'url(image)'),visible:layer.classList.contains('is-visible'),cursorHidden:document.documentElement.hasAttribute('data-cozy-cursor-visible'),ringOpacity:getComputedStyle(ring).opacity,host:layer.parentElement===document.body?'body':layer.parentElement?.className,fullscreen:!!document.fullscreenElement,parentCorrect:layer.parentElement===(document.fullscreenElement||document.body),active:document.documentElement.dataset.adminCursorMode||'',topVisible:getComputedStyle(layer).visibility};
  },selector);
}
async function expectRing(page,selector){
  const r=await readPointer(page,selector);
  assert.equal(r.visible,true,JSON.stringify(r));
  assert.equal(r.cursorHidden,true,JSON.stringify(r));
  assert.equal(r.cursor,'none',JSON.stringify(r));
  assert.equal(r.parentCorrect,true,JSON.stringify(r));
  assert.equal(r.topVisible,'visible',JSON.stringify(r));
  return r;
}
async function expectNative(page,selector,nativeMode=true){
  const r=await readPointer(page,selector);
  assert.equal(r.cursorHidden,false,JSON.stringify(r));
  assert.equal(r.visible,false,JSON.stringify(r));
  assert.notEqual(r.cursor,'none',JSON.stringify(r));
  if(nativeMode)assert.equal(r.active,'native',JSON.stringify(r));
  return r;
}
try{
 const ring=await context(undefined);
 try{
  const {page}=ring;
  await page.goto(base+'/login');
  await page.waitForFunction(()=>document.documentElement.dataset.adminMode==='cozy');
  assert.equal(await page.locator(layer).count(),1);
  console.log('login ring',await expectRing(page,'.login-brand'));
  console.log('login field native fallback',await expectNative(page,'input',false));
  await page.goto(base+'/dashboard');
  await page.waitForFunction(()=>document.documentElement.dataset.adminMode==='cozy');
  console.log('admin ring',await expectRing(page,'.cozy-brand'));
  // Opaque preview frame: a native pointer is required, not cross-frame script injection.
  await page.evaluate(()=>{const f=document.createElement('iframe');f.id='cursor-preview-fixture';f.setAttribute('sandbox','');f.srcdoc='<body style="margin:0;width:100vw;height:100vh;cursor:auto">Preview</body>';f.style.cssText='position:fixed;right:8px;bottom:8px;width:180px;height:110px;z-index:99999';document.body.append(f)});
  const frameBox=await page.locator('#cursor-preview-fixture').boundingBox();
  await page.mouse.move(frameBox.x-10,frameBox.y+20);
  await page.mouse.move(frameBox.x+50,frameBox.y+35,{steps:8});
  assert.notEqual(await page.locator('#cursor-preview-fixture').evaluate(el=>getComputedStyle(el).cursor),'none');
  assert.notEqual(await page.frameLocator('#cursor-preview-fixture').locator('body').evaluate(el=>getComputedStyle(el).cursor),'none');
  await page.evaluate(()=>document.getElementById('cursor-preview-fixture').remove());
  console.log('opaque iframe fallback + resume',await expectRing(page,'.cozy-brand'));
  assert.equal(await page.locator(layer).count(),1);
  await page.goto(base+'/md-files/new');
  await page.locator('.aw-full-toggle').waitFor({state:'visible',timeout:20000});
  await page.locator('.aw-full-toggle').click();
  await page.waitForFunction(()=>!!document.fullscreenElement);
  const full=await expectRing(page,'.aw-full-toggle');assert.equal(full.fullscreen,true);
  console.log('article fullscreen ring',full);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.fullscreenElement);
  console.log('article exit fullscreen',await expectRing(page,'.cozy-brand'));
 }finally{await ring.ctx.close();}
 const native=await context({cursorPreset:'default',cursorSize:32});
 try{
  const {page}=native;
  await page.goto(base+'/login');
  await page.waitForFunction(()=>document.documentElement.dataset.adminCursorMode==='native');
  console.log('native login selected',await expectNative(page,'.login-brand'));
  await page.goto(base+'/appearance?tab=widgets');
  await page.locator('.ws-fullscreen').waitFor({state:'visible',timeout:20000});
  await page.locator('.ws-fullscreen').click();
  await page.waitForFunction(()=>!!document.fullscreenElement);
  const r=await expectNative(page,'.ws-fullscreen');assert.equal(r.fullscreen,true);
  console.log('component fullscreen native',r);
 }finally{await native.ctx.close();}
 const image=await context({cursorPreset:'doll-angel',cursorSize:32});
 try{
  const {page}=image;
  await page.goto(base+'/login');
  await page.waitForFunction(()=>document.documentElement.hasAttribute('data-chunyun-active'),{timeout:15000});
  const login=await readPointer(page,'.login-brand');
  assert.match(login.cursor,/url\(/,JSON.stringify(login));assert.equal(login.visible,false);
  console.log('saved custom login',login);
  await page.goto(base+'/appearance?tab=widgets');
  await page.locator('.ws-fullscreen').waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(()=>document.documentElement.hasAttribute('data-chunyun-active'));
  await page.locator('.ws-fullscreen').click();
  await page.waitForFunction(()=>!!document.fullscreenElement);
  const full=await readPointer(page,'.ws-fullscreen');assert.match(full.cursor,/url\(/,JSON.stringify(full));assert.equal(full.visible,false);assert.equal(full.fullscreen,true);
  console.log('custom cursor component fullscreen',full);
  await page.goto(base+'/md-files/new');
  await page.locator('.aw-full-toggle').waitFor({state:'visible',timeout:20000});
  await page.waitForFunction(()=>document.documentElement.hasAttribute('data-chunyun-active'));
  await page.locator('.aw-full-toggle').click();await page.waitForFunction(()=>!!document.fullscreenElement);
  const r=await readPointer(page,'.aw-full-toggle');assert.match(r.cursor,/url\(/,JSON.stringify(r));assert.equal(r.fullscreen,true);
  console.log('custom cursor article fullscreen',r);
 }finally{await image.ctx.close();}
 const animated=await context({cursorPreset:'chunyun',cursorSize:40});
 try{
  const {page}=animated;await page.goto(base+'/login');await page.waitForFunction(()=>document.documentElement.hasAttribute('data-chunyun-active'));
  const r=await readPointer(page,'.login-brand');assert.match(r.cursor,/url\(/,JSON.stringify(r));assert.equal(await page.locator('html').getAttribute('data-eysnter-cursor-size'),'40');assert.equal(r.visible,false);console.log('saved dynamic preset 40px loaded',r);
 }finally{await animated.ctx.close();}
 const failure=await context({cursorPreset:'doll-angel',cursorSize:32},false,true);
 try{
  const {page}=failure;await page.goto(base+'/login');await page.waitForFunction(()=>document.documentElement.dataset.adminCursorMode==='image');
  console.log('runtime failure native fallback',await expectNative(page,'.login-brand',false));
 }finally{await failure.ctx.close();}
 const mobile=await context(undefined,true);
 try{
  const {page}=mobile;await page.goto(base+'/login');await page.locator('.login-brand').waitFor();
  assert.equal(await page.locator(layer).evaluate(el=>el.classList.contains('is-visible')),false);
  assert.equal(await page.locator('html').getAttribute('data-cozy-cursor-visible'),null);
  console.log('mobile: no overlay or cursor suppression');
 }finally{await mobile.ctx.close();}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log('All admin cursor visibility cases passed; no writes/page errors.');
}finally{await browser.close();}
