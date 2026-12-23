import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const url=process.argv[2]||'http://127.0.0.1:13471/', baseline=process.argv.includes('--baseline');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
const result=[];
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.swup?.hooks);
  const link=page.locator('#post-list a.m3-blog-postcard__title').first();
  const target=await link.getAttribute('href',{timeout:8000});
  await link.scrollIntoViewIfNeeded();await page.waitForTimeout(400);
  await page.evaluate(()=>{
   window.savedShell=[...document.querySelectorAll('#sidebar, #sidebar-secondary, #eysnter-langcore-mascot, #eysnter-langcore-player iframe, [data-music-player], audio')];
   window.routeProbe={frames:[],events:[],ticks:0,active:true};
   const probe=window.routeProbe;
   const sample=(event)=>{
    const current=document.querySelector('#swup-container')?.dataset.currentPage||'';
    const wrong=[...document.querySelectorAll('[data-sidebar-pages]')].filter(w=>{
     const pages=w.dataset.sidebarPages.split(',').filter(Boolean);
     return (pages.length===0||pages.includes(current))===w.classList.contains('hidden');
    }).length;
    const wrongGroups=[...document.querySelectorAll('[data-sidebar-group]')].filter(g=>!!g.querySelector('[data-sidebar-pages]:not(.hidden)')===g.classList.contains('hidden')).length;
    return {event,t:Math.round(performance.now()),current,wrong,wrongGroups,opacity:getComputedStyle(document.querySelector('#content-wrapper')).opacity};
   };
   for(const name of ['visit:start','content:replace','page:view','visit:end','scroll:end'])document.addEventListener('swup:'+name,()=>probe.events.push(sample(name)));
   const loop=()=>{if(!probe.active)return;probe.frames.push(sample('frame'));probe.ticks++;requestAnimationFrame(loop)};requestAnimationFrame(loop);
  });
  let pending;
  if(mobile&&!baseline){
   // Hold the article response without touching the server: the old page must remain readable.
   await page.route(new URL(target,url).href,async route=>{
    await new Promise(r=>setTimeout(r,350));
    pending=await page.evaluate(()=>({current:document.querySelector('#swup-container').dataset.currentPage,opacity:getComputedStyle(document.querySelector('#swup-container')).opacity}));
    await route.continue();
   },{times:1});
  }
  await link.click({force:true,timeout:12000});
  await page.waitForFunction(()=>document.querySelector('#swup-container')?.dataset.currentPage==='post',{},{timeout:20000});
  await page.waitForTimeout(1350);
  await page.goBack({waitUntil:'commit'});
  await page.waitForFunction(()=>document.querySelector('#swup-container')?.dataset.currentPage==='home',{},{timeout:20000});await page.waitForTimeout(1000);
  const r=await page.evaluate(()=>{
   const p=window.routeProbe;p.active=false;
   return {wrongFrames:p.frames.filter(f=>f.wrong||f.wrongGroups).length,firstPost:p.frames.find(f=>f.current==='post'),events:p.events,retained:window.savedShell.map(e=>[e.id||e.tagName,e.isConnected]),wrappers:document.querySelectorAll('[data-sidebar-pages]').length};
  });
  result.push({mobile,target,errors,pending,...r});console.log(JSON.stringify(result.at(-1)));
  if(!baseline){assert.ok(r.wrappers);assert.ok(r.events.some(e=>e.event==='content:replace'&&e.current==='post'));assert.equal(r.wrongFrames,0);assert.equal(r.firstPost.opacity,'1');assert.ok(r.retained.length&&r.retained.every(x=>x[1]));assert.equal(errors.length,0);if(mobile)assert.deepEqual(pending,{current:'home',opacity:'1'});}
  if(!baseline){await page.emulateMedia({reducedMotion:'reduce'});await page.goto(new URL(target,url).href,{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#swup-container').getAttribute('data-current-page'),'post');const bad=await page.locator('[data-sidebar-pages]').evaluateAll(all=>all.filter(w=>{const a=w.dataset.sidebarPages.split(',').filter(Boolean);return (a.length===0||a.includes('post'))===w.classList.contains('hidden')}).length);assert.equal(bad,0);}
  await page.close();
 }
}finally{await browser.close();}
