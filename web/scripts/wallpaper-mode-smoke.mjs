import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.WALLPAPER_FIXTURE_FRONT;
assert.ok(base&&/^http:\/\/127\.0\.0\.1:\d+$/.test(base),'Set isolated staged front; do not use normal preview');
assert.notEqual(base,'http://127.0.0.1:13471');
const asset='/images/design-preview-cover.svg';
const browser=await chromium.launch({channel:'chrome',headless:true});
let checks=0;
try{
 for(const viewport of [{width:1366,height:850},{width:390,height:844}]){
  const context=await browser.newContext({viewport,javaScriptEnabled:false});
  await context.route('**/*',async route=>{const u=new URL(route.request().url());return u.origin===base&&['GET','HEAD'].includes(route.request().method())?route.continue():route.abort()});
  for(const scope of ['home','post'])for(const [mode,layout] of [['banner','classic'],['fullscreen','classic'],['fullscreen','hero'],['overlay','classic'],['none','classic']]){
   const response=await fetch(base+'/_appearance-preview/',{method:'POST',headers:{Origin:'http://127.0.0.1:15173','Content-Type':'application/json'},body:JSON.stringify({page:scope,purpose:'design',viewport:viewport.width>1024?'desktop':'mobile',mode:'light',appearance:{theme:{wallpaperMode:mode,fullscreenLayout:layout,overlayOpacity:.8,overlayBlur:10,overlayCardOpacity:.6},banner:{desktopImages:[asset],mobileImages:[asset],dimEnable:true,dimOpacity:.3},pageWidgets:{home:{left:[{id:'profile',slot:'top'}],right:[]},post:{left:[{id:'profile',slot:'top'}],right:[]}}}})});
   assert.equal(response.status,200);
   const {html}=await response.json();
   assert.ok(html.includes('data-wallpaper-mode="'+mode+'"'));
   assert.ok(html.includes('data-fullscreen-layout="'+layout+'"'));
   const page=await context.newPage();
   await page.route(base+'/__wallpaper_fixture',route=>route.fulfill({status:200,contentType:'text/html',body:html}));
   await page.goto(base+'/__wallpaper_fixture');
   const geometry=await page.evaluate(()=>{const el=document.querySelector('#banner-wrapper'), card=document.querySelector('.m3-blog-postcard,.m3-card,.m3-profile'), img=el?.querySelector('img.banner-stage__image--front'),media=el.querySelector('.banner-stage__media');return {visible:getComputedStyle(el).display!=='none',position:getComputedStyle(el).position,height:el.getBoundingClientRect().height,mainTop:parseFloat(getComputedStyle(document.querySelector('#main-layout')).top),card:getComputedStyle(card).backgroundColor,copy:getComputedStyle(el.querySelector('.banner-stage__copy--home')).display,valid:el.dataset.designBannerValid,width:img?.naturalWidth,viewportHeight:innerHeight,opacity:getComputedStyle(el).opacity,blur:getComputedStyle(media).filter}});
   console.log(viewport.width,scope,mode,layout,geometry);
   const flow=mode==='banner'||mode==='fullscreen'&&layout==='classic';
   const visible=mode!=='none'&&(!flow||scope==='home'||viewport.width>=1024);
   assert.equal(geometry.visible,visible);
   if(visible){assert.equal(geometry.valid,'true');assert.ok(geometry.width>0)}
   if(!visible) assert.ok(geometry.mainTop<100);
   else if(mode==='fullscreen'&&scope==='home'){
    assert.ok(Math.abs(geometry.height-geometry.viewportHeight)<2);
    assert.ok(Math.abs(geometry.mainTop-geometry.viewportHeight)<2);
    assert.equal(geometry.copy,'flex');
    assert.equal(geometry.position,layout==='classic'?'absolute':'fixed');
    if(layout==='classic') assert.equal(geometry.blur,'none');
   }else if(mode==='overlay'||mode==='fullscreen'&&layout==='hero'){
    assert.equal(geometry.position,'fixed');assert.ok(geometry.mainTop<100);
    assert.equal(geometry.copy,'none');assert.equal(geometry.blur,'blur(10px)');
    assert.match(geometry.card,/\/\s*0\.6|rgba\([^)]*,\s*0\.6/);
    if(mode==='overlay')assert.equal(geometry.opacity,'0.8');
   }else if(scope==='post'){assert.ok(Math.abs(geometry.height-Math.max(viewport.height*.45,380))<2);assert.ok(geometry.mainTop<geometry.height)}
   checks++;await page.close();
  }
  await context.close();
 }
 console.log(checks+' source-faithful wallpaper cases verified');
}finally{await browser.close()}