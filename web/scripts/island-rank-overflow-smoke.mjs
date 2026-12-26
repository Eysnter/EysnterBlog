import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const front=process.env.STUDIO_FIXTURE_FRONT||'http://127.0.0.1:13471';
const renderer=await fetch(front+'/_appearance-preview/',{
 method:'POST',headers:{'Content-Type':'application/json',Origin:'http://127.0.0.1:15173'},
 body:JSON.stringify({page:'dashboard',purpose:'design',mode:'light',siteTheme:'island-journal',viewport:'desktop',appearance:{theme:{siteTheme:'island-journal'},pageWidgets:{dashboard:{left:[{id:'dash-popular',slot:'top',collapseAfter:4}],right:[{id:'dash-regions',slot:'top'}]}}}})
});
assert.equal(renderer.status,200);
const {html}=await renderer.json();
assert.match(html,/ij-rank-bars__row/,'SSR fixture must contain ranked sidebar');
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1360,height:950},deviceScaleFactor:1,reducedMotion:'reduce',extraHTTPHeaders:{DNT:'1'}});
 const fixture=front+'/_island-rank-fixture/';
 await page.route('**/*',route=>{
  const q=route.request(),u=new URL(q.url());
  if(q.url()===fixture) return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(u.origin===front&&q.method()==='GET'&&q.resourceType()!=='media'&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)&&/^\/(?:_astro|assets|images|fonts|shell-styles)\//.test(u.pathname))return route.continue();
  return route.abort();
 });
 await page.goto(fixture,{waitUntil:'domcontentloaded'});
 await page.locator('.ij-rank-bars').first().waitFor({state:'visible'});
 await page.evaluate(()=>document.fonts.ready);
 const result=await page.evaluate(()=>{
   const list=document.querySelector('.ij-rank-bars');
   const card=list.closest('.ij-widget-card');
   const bounds=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width}};
   return {card:bounds(card),list:bounds(list),rows:[...list.querySelectorAll('.ij-rank-bars__row')].map(e=>({row:bounds(e),top:bounds(e.querySelector('.ij-rank-bars__top')),progress:bounds(e.lastElementChild),label:bounds(e.querySelector('.ij-rank-bars__name')),value:bounds(e.querySelector('.ij-rank-bars__val'))}))};
 });
 console.log(JSON.stringify(result));
 assert.ok(result.rows.length>=4);
 for(const row of result.rows)for(const [kind,r] of Object.entries(row)) {
  assert.ok(r.left>=result.card.left-1&&r.right<=result.card.right+1,kind+' exceeds card: '+r.right+' > '+result.card.right);
 }
 console.log('PASS: native Island dashboard rank rows and progress stay inside the card');
}finally{await browser.close();}
