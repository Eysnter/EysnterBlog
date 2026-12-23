import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const url=process.argv[2] || 'http://127.0.0.1:14373/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[], bad=[], png=new Set();let manifests=0;
 page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.text().includes('Chunyun cursor unavailable'))errors.push(m.text())});
 page.on('response',r=>{if(r.url().includes('/cursors/chunyun/')){if(r.url().endsWith('.png'))png.add(r.url());if(r.url().endsWith('/manifest.json'))manifests++;if(r.status()>=400)bad.push([r.status(),r.url()]);}});
 const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});assert.equal(response.status(),200);
 await page.waitForSelector('html[data-chunyun-active]',{state:'attached',timeout:30000});
 const manifest=await page.evaluate(()=>fetch('/cursors/chunyun/manifest.json').then(r=>r.json()));
 const states=Object.keys(manifest.states);
 // Test the native cursor CSS against all authored states with isolated, disposable DOM fixtures.
 await page.evaluate(states=>{
  const box=document.createElement('div');box.id='cursor-test-fixture';box.style.cssText='position:fixed;top:80px;left:330px;width:450px;display:grid;grid-template-columns:repeat(5,1fr);z-index:999999;background:white;padding:8px';
  for(const st of states){const b=document.createElement('button');b.dataset.cursorState=st;b.textContent=st;b.style.cssText='min-height:44px;color:black;background:#f3dbff';box.append(b);}
  const i=document.createElement('input');i.id='cursor-edit-test';i.type='text';i.style.cssText='grid-column:span 5;height:36px;color:black';box.append(i);document.body.append(box);
 },states);
 for(const state of states){
  const el=page.locator('[data-cursor-state="'+state+'"]');await el.hover();
  await page.waitForFunction(st=>document.documentElement.style.getPropertyValue('--chunyun-cursor').includes('/'+st+'-'),state,{timeout:3000});
  const c=await el.evaluate(e=>getComputedStyle(e).cursor);
  assert.ok(c.includes('/'+state+'-'),state+' cursor '+c);
  const f=manifest.states[state].frames[0];assert.ok(c.includes(' '+f.hotspot.join(' ')+','),state+' hotspot '+c);
 }
 const pointer=page.locator('[data-cursor-state=pointer]');await pointer.hover();let seen=new Set();
 for(let i=0;i<10;i++){seen.add(await pointer.evaluate(e=>getComputedStyle(e).cursor));await page.waitForTimeout(120);}
 assert.ok(seen.size>2,'animated pointer should advance');
 const input=page.locator('#cursor-edit-test');await input.hover();await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--chunyun-cursor').includes('/text-'));await input.fill('123测试');assert.equal(await input.inputValue(),'123测试');
 await page.emulateMedia({reducedMotion:'reduce'});await pointer.hover();await page.waitForTimeout(200);const still=await pointer.evaluate(e=>getComputedStyle(e).cursor);await page.waitForTimeout(500);assert.equal(await pointer.evaluate(e=>getComputedStyle(e).cursor),still);
 await page.emulateMedia({reducedMotion:'no-preference'});await page.evaluate(()=>document.querySelector('#cursor-test-fixture').remove());
 const frame=page.frameLocator('#eysnter-langcore-player iframe');
 await frame.locator('html[data-chunyun-active]').waitFor({state:'attached',timeout:15000});
 await frame.locator('canvas').hover();await page.waitForTimeout(150);
 const inFrame=await frame.locator('canvas').evaluate(e=>getComputedStyle(e).cursor);
 assert.ok(inFrame.includes('/pointer-'),'mascot same-origin iframe '+inFrame);
 const nav=page.locator('a[href="/archive/"]').filter({visible:true}).first();await nav.hover();await nav.click();await page.waitForURL('**/archive/',{timeout:30000});assert.ok(await page.locator('html[data-chunyun-active]').count());
 assert.ok(manifests<=2,'one runtime manifest load (plus explicit test)');
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});let mobileAssets=0;mobile.on('request',r=>{if(r.url().includes('/cursors/chunyun/')&&(r.url().endsWith('.png')||r.url().endsWith('manifest.json')))mobileAssets++});
 await mobile.goto(url,{waitUntil:'domcontentloaded'});await mobile.waitForTimeout(1500);
 assert.equal(await mobile.locator('html[data-chunyun-active]').count(),0);assert.equal(mobileAssets,0);
 assert.equal(bad.length,0);assert.equal(errors.length,0);assert.equal(png.size,96);
 console.log(JSON.stringify({allStates:states.length,frames:png.size,animatedSteps:seen.size,textEditing:true,reducedMotion:true,mascotFrame:true,swupRoute:page.url(),mobileAssets,networkErrors:bad,errors}));
}finally{await browser.close();}

