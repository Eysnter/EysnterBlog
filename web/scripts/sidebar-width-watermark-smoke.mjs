import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const front=process.env.SIDEBAR_FIXTURE_FRONT||'http://127.0.0.1:13471';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const p=await browser.newPage({viewport:{width:2048,height:1049},reducedMotion:'reduce',extraHTTPHeaders:{DNT:'1'}});
 await p.route('**/*',r=>{const q=r.request();return new URL(q.url()).origin===front&&q.method()==='GET'&&q.resourceType()!=='media'&&!q.url().includes('/assets/music/')?r.continue():r.abort()});
 await p.goto(front+'/',{waitUntil:'domcontentloaded'});await p.waitForTimeout(700);
 const data=await p.evaluate(()=>{
  const visible=e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
  const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,w:r.width,h:r.height}};
  return [...document.querySelectorAll('aside')].filter(e=>e.querySelector('.sidebar-widget')&&visible(e)).map(e=>{
   const widgets=[...e.querySelectorAll('.sidebar-widget')].filter(visible).map(w=>{
    const c=w.querySelector('.m3-profile,.m3-card,.wc3-card,.wpc-card')||w;
    const g=w.closest('[data-sidebar-group]');const css=getComputedStyle(c,'::after');
    return {id:w.dataset.autoCardKind,card:rect(c),group:rect(g),padding:getComputedStyle(g).padding,margin:getComputedStyle(g).margin,mask:css.maskImage,content:css.content};
   });
   return {id:e.id,column:rect(e),widgets};
  })
 });
 console.log(JSON.stringify(data));assert.ok(data.length>0);
 for(const side of data){for(const w of side.widgets){assert.ok(Math.abs(w.card.w-side.column.w)<1,side.id+' '+w.id+' width '+w.card.w+' vs '+side.column.w);assert.ok(Math.abs(w.card.x-side.column.x)<1,side.id+' '+w.id+' left edge mismatch');assert.ok(!w.mask.includes('card-decor'),side.id+' '+w.id+' default watermark still visible');}}
}finally{await browser.close()}
