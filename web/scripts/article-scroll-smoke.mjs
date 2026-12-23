import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.argv[2]||'http://127.0.0.1:13471/', baseline=process.argv.includes('--baseline');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,reducedMotion:baseline?'no-preference':'reduce'});
  const faults=[];page.on('pageerror',e=>faults.push(e.message));
  await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.swup?.hooks);
  const links=page.locator('#post-list a.m3-blog-postcard__title');const count=await links.count();
  assert.ok(count>0,'home posts');
  const link=links.nth(Math.min(5,count-1));const target=await link.getAttribute('href');
  await link.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await page.waitForTimeout(400);
  const sourceY=await page.evaluate(()=>Math.round(scrollY));assert.ok(sourceY>300,'scrolled home '+sourceY);
  await page.evaluate(()=>{
   const read=(event)=>({event,t:Math.round(performance.now()),y:Math.round(scrollY),route:document.querySelector('#swup-container')?.dataset.currentPage,wrong:[...document.querySelectorAll('[data-sidebar-pages]')].filter(w=>{const a=w.dataset.sidebarPages.split(',').filter(Boolean);return (a.length===0||a.includes(document.querySelector('#swup-container')?.dataset.currentPage))===w.classList.contains('hidden')}).length});
   const trace={events:[],frames:[],active:true};window.scrollProbe=trace;
   for(const name of ['visit:start','content:replace','page:view','scroll:start','scroll:end','visit:end'])document.addEventListener('swup:'+name,()=>trace.events.push(read(name)));
   const loop=()=>{if(!trace.active)return;trace.frames.push(read('frame'));requestAnimationFrame(loop)};requestAnimationFrame(loop);
  });
  await link.click({force:true});await page.waitForFunction(()=>document.querySelector('#swup-container')?.dataset.currentPage==='post');
  await page.waitForTimeout(1350);
  const heading = await page.evaluate(()=>[...document.querySelectorAll('.prose :is(h2,h3)[id]')].map(e=>({id:e.id,y:e.getBoundingClientRect().top+scrollY})).find(x=>x.y>1000)?.id);
  const d=await page.evaluate(()=>{const p=window.scrollProbe;const e=p.events.find(x=>x.event==='content:replace'&&x.route==='post');const f=p.frames.filter(x=>x.route==='post');return {commitY:e?.y,firstFrameY:f[0]?.y,firstTopMs:f.find(x=>x.y<2)?.t-e?.t,lastY:Math.round(scrollY),wrongFrames:f.filter(x=>x.wrong).length,positiveFrames:f.filter(x=>x.y>1).length,sample:f.slice(0,10).map(x=>[x.t-e?.t,x.y]),trace:p.events.filter(x=>x.t>=e?.t).map(x=>[x.event,x.t-e.t,x.y])}});
  await page.goBack({waitUntil:'commit'});await page.waitForFunction(()=>document.querySelector('#swup-container')?.dataset.currentPage==='home');await page.waitForTimeout(1100);
  const restored=await page.evaluate(()=>{window.scrollProbe.active=false;return Math.round(scrollY)});
  console.log(JSON.stringify({base,mobile,sourceY,target,restored,faults,...d}));
  if(!baseline){assert.equal(d.commitY,0);assert.equal(d.firstFrameY,0);assert.equal(d.positiveFrames,0);assert.equal(d.wrongFrames,0);assert.ok(Math.abs(sourceY-restored)<=4,'back restoration expected '+sourceY+', got '+restored);assert.equal(faults.length,0);}
  if(!baseline&&heading){
   // Exercise an actual destination fragment on a forward navigation. Reading
   // the destination's heading id avoids testing a made-up anchor.
   const hashURL=new URL(target,base);hashURL.hash=heading;
   await link.evaluate((a,u)=>{a.href=u},hashURL.href);
   await link.click({force:true});
   await page.waitForFunction(id=>{const h=document.getElementById(id);return h&&decodeURIComponent(location.hash.slice(1))===id&&Math.abs(h.getBoundingClientRect().top)<180},heading,{timeout:20000});
   assert.ok(await page.evaluate(()=>scrollY)>500,'fragment scroll preserved');
   console.log(JSON.stringify({mobile,articleAnchor:true,hash:heading}));
  }
  await page.close();
 }
}finally{await browser.close()}
