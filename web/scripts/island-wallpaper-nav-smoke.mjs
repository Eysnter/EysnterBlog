import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const front=process.env.ISLAND_WALLPAPER_FRONT||'http://127.0.0.1:13479';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(const width of [1440,390]){
  for(const position of ['wallpaper','content']){
   const input={page:'home',purpose:'live',mode:'light',siteTheme:'island-journal',viewport:width===390?'mobile':'desktop',appearance:{theme:{siteTheme:'island-journal'},island:{wallpaperStyle:'aemeath-hero',wallpaperNavPosition:position,wallpaperStickers:true,wallpaperWaves:false},banner:{desktopImages:['/assets/anime/cmmn.webp'],mobileImages:['/assets/anime/lkls.webp']}}};
   const res=await fetch(front+'/_appearance-preview/',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://127.0.0.1:15173'},body:JSON.stringify(input)});
   assert.equal(res.status,200);
   const {html}=await res.json();
   assert.match(html,new RegExp('data-ij-nav-position="'+position+'"'));
   const path=front+'/island-wallpaper-check/';
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',extraHTTPHeaders:{DNT:'1'}});
   await page.route('**/*',route=>{
    const q=route.request(),u=new URL(q.url());
    if(q.url()===path)return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(u.origin===front&&q.method()==='GET'&&q.resourceType()!=='media'&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname))return route.continue();
    return route.abort();
   });
   await page.goto(path,{waitUntil:'domcontentloaded'});
   await page.locator('.ij-wp-hero').waitFor();
   await page.locator('.ij-header-shell').waitFor();
   const r=await page.evaluate(()=>{
    const h=document.querySelector('.ij-header-shell'),hero=document.querySelector('.ij-wp-hero'),stage=document.querySelector('#island-home-content');
    return {position:getComputedStyle(h).position,navY:h.getBoundingClientRect().top,navBottom:h.getBoundingClientRect().bottom,heroBottom:hero.getBoundingClientRect().bottom,stageY:stage.getBoundingClientRect().top,width:document.documentElement.scrollWidth,viewport:innerWidth,count:document.querySelectorAll('.ij-header-shell').length};
   });
   console.log(width,position,JSON.stringify(r));
   assert.equal(r.count,1);
   assert.ok(r.width<=r.viewport+1);
   if(position==='wallpaper'){assert.equal(r.position,'fixed');assert.ok(r.navY<35);}
   else {assert.equal(r.position,'sticky');assert.ok(r.navY>=r.heroBottom-1);assert.ok(r.navBottom<=r.stageY+2);}
   await page.close();
  }
 }
 console.log('PASS: two navigation placements, desktop and mobile, no duplicate headers or horizontal overflow');
} finally {await browser.close()}
