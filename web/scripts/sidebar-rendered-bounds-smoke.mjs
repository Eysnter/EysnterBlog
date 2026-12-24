
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {JSDOM,VirtualConsole}=createRequire(new URL('../../admin/package.json',import.meta.url))('jsdom');
import {WIDGET_CATALOG,PAGE_SCOPE_LIST,getAvailableWidgetsForScope,DEFAULT_PAGE_WIDGETS} from '../../admin/src/utils/pageWidgetsCatalog.ts';
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471',renderer=process.env.STUDIO_FIXTURE_FRONT||front;
const out=new URL('../../.local/widget-studio-v2/',import.meta.url);
let settings={sidebar:{profileCardStyle:'reference'},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'},{id:'announcement',slot:'top'}],right:[{id:'tags',slot:'sticky',collapseAfter:6}]}}};
let writes=0,publicReads=0,forceUnavailable=false;
let realPublicTitles=[],realPublicName='';
const mutations=[],leaks=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:1});
const page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));
const token='fixture-widget-studio-v2-token';
async function fixtureRoute(route){
 const req=route.request(),u=new URL(req.url()),method=req.method(),path=u.pathname;
 if(u.origin===front){
   const h=await req.allHeaders();
   if(h.authorization||h.cookie||req.url().includes(token))leaks.push('credential on public request');
   // This one POST is a read-only, request-isolated public SSR snapshot endpoint.
   if(/^\/_appearance-preview\/?$/.test(path)){
     if(method==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
     if(method==='POST'){
       publicReads++;
       const body=req.postDataJSON();assert.equal(body.purpose,'design');
       if(JSON.stringify(body).includes(token)||body.appearance?.extras)leaks.push('private admin draft on public renderer');
       if(forceUnavailable)return route.fulfill({status:503,json:{error:'fixture unavailable'},headers:{'Access-Control-Allow-Origin':admin}});
       const r=await route.fetch({url:renderer+u.pathname+u.search});
       if(r.ok()&&body.page==='home'){
         const data=await r.json();
         const dom=new JSDOM(data.html,{virtualConsole:new VirtualConsole()});
         try{const doc=dom.window.document;realPublicTitles=[...doc.querySelectorAll('.m3-blog-postcard__title')].map(e=>e.textContent.replace(/\s+/g,' ').trim().slice(0,200)).filter(Boolean);const brand=doc.querySelector('#navbar a[href="/"],#navbar a[href="https://blog.eysnter.cn/"],#navbar div > a.group');realPublicName=(brand?.querySelector('span.text-lg')?.textContent||brand?.textContent||'').replace(/\s+/g,' ').trim().slice(0,120);}finally{dom.window.close();}
       }
       return route.fulfill({response:r});
     }
   }
   if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.abort();}
   // Only actual public assets; no arbitrary front endpoint requests.
   if(/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path))return renderer===front?route.continue():route.fulfill({response:await route.fetch({url:renderer+path+u.search})});
   return route.abort();
 }
 if(u.origin!==admin)return route.abort();
 if(!path.includes('/api/v1/')){
   if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.abort();}
   return route.continue();
 }
 let data={};
 if(path.endsWith('/auth/refresh'))data={access_token:token};
 else if(path.endsWith('/users/me'))data={id:17,username:'fixture',is_superuser:true,is_active:true};
 else if(path.endsWith('/site-config/appearance')){
   if(method==='PUT'){writes++;settings=req.postDataJSON().settings;}
   data={settings};
 }else if(!['GET','HEAD','OPTIONS'].includes(method)){
   mutations.push(method+' '+path);return route.fulfill({status:405,json:{}});
 }
 return route.fulfill({json:data});
}
await context.route('**/*',fixtureRoute);
const library=page.locator('.ws-library'),canvas=page.locator('.ws-canvas'),inspector=page.locator('.ws-inspector');
const libraryToggle=page.getByRole('button',{name:'组件库',exact:true});
const inspectorToggle=page.getByRole('button',{name:'组件属性',exact:true});
async function showLibrary(){if(!(await library.isVisible()))await libraryToggle.click();await wait(library);}
async function closePanels(){if(await library.isVisible())await library.getByRole('button',{name:'关闭组件库',exact:true}).click();if(await inspector.isVisible())await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();}
async function selectWidget(id){await closePanels();await widget(id).click();await wait(inspector);}
const filter=name=>library.getByRole('button',{name,exact:true});
const search=library.getByRole('searchbox',{name:'搜索可用组件',exact:true});
const lib=id=>library.locator('[data-library-widget="'+id+'"]');
const unavailable=id=>library.locator('[data-unavailable-widget="'+id+'"]');
const widget=id=>canvas.locator('[data-studio-widget="'+id+'"]');
const col=id=>canvas.locator('[data-studio-column="'+id+'"]');
const order=async id=>col(id).locator('[data-studio-widget]').evaluateAll(els=>els.map(e=>e.dataset.studioWidget));
const wait=async el=>{await el.waitFor({state:'visible',timeout:20000});assert.ok(await el.isVisible());};
const poll=async(fn,msg,ms=15000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await new Promise(r=>setTimeout(r,120));}throw Error(msg+' (last '+last+')');};
const ids=async selector=>library.locator(selector).evaluateAll(els=>els.map(e=>e.dataset.libraryWidget??e.dataset.unavailableWidget));
const sameIds=async(selector,expected,label)=>{const got=await ids(selector);assert.equal(new Set(got).size,got.length,label+' has duplicates');assert.deepEqual(got.sort(),[...expected].sort(),label+' wrong membership');};
async function useFilter(name){await showLibrary();await filter(name).click();assert.equal(await filter(name).getAttribute('aria-pressed'),'true');}
async function scope(key){
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption(key);
 await showLibrary();
}
const selectedIds=key=>{
 const l=settings.pageWidgets[key]??DEFAULT_PAGE_WIDGETS[key];
 return [...l.left,...l.right].map(w=>w.id);
};
async function nativeMetrics(){
 return canvas.locator('.ws-paper').evaluate(e=>{
   const v=e.closest('.ws-viewport'),content=e.querySelector('.wsp-page-content');
   return {device:v.dataset.device,zoom:getComputedStyle(e).zoom,width:e.getBoundingClientRect().width,viewport:v.clientWidth,
     wholeRaster:[...e.querySelectorAll('.wsp-capture,img')].filter(i=>/(?:\/widget-studio\/(?:page-|nav|profile-|music|stats|calendar)|wsp-capture)/.test(i.getAttribute('src')||'')).length,
     headings:content?.querySelectorAll('h1,h2,h3,h4').length||0,nativeText:content?.innerText?.trim().length||0,
     contentClass:content?.className||'',textSize:content?getComputedStyle(content).fontSize:null};
 });
}
const metrics={};
async function assertNative(label){
 const m=await nativeMetrics();const frame=canvas.locator('.wsp-live-center');
 if(await frame.count()){assert.equal(await frame.getAttribute('sandbox'),'allow-scripts');assert.ok(await frame.evaluate(e=>e.hasAttribute('credentialless')));const inside=canvas.frameLocator('.wsp-live-center');await inside.locator('body').waitFor({state:'attached'});assert.equal(await inside.locator('script').count(),1);assert.ok(await inside.locator('script').evaluate(e=>!!e.nonce&&e.textContent.includes('studio:center-height')));m.nativeText=(await inside.locator('body').innerText()).trim().length;m.headings=await inside.locator('h1,h2,h3,h4').count();}
 metrics[label]=m;
 assert.ok(Math.abs(Number(m.zoom)-1)<.01,label+' readable mode must not shrink font using CSS zoom');
 assert.ok(m.width<=m.viewport+3,label+' readable preview overflows its viewport');
 assert.equal(m.wholeRaster,0,label+' still uses whole-page/card JPEGs');
 assert.ok(m.nativeText>8,label+' content lacks native text');
}
try{
 const proof=new URL('../../.local/sidebar-measured-bounds/',import.meta.url);await mkdir(proof,{recursive:true});
 const publicResponse=await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json());
 const pub=publicResponse.appearance_settings;
 const original=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!==undefined).map(k=>[k,pub[k]]));
 settings=structuredClone(original);
 const result={},seen=new Set();const grid=canvas.locator('.ws-page-grid');
 const layer=()=>canvas.locator('iframe[data-studio-widget-layer]');const frame=()=>canvas.frameLocator('iframe[data-studio-widget-layer]');
 const epsilon=2.5;
 const paintedSelectors={announcement:'.m3-card',profile:'.m3-profile,.wpc-card', 'latest-moments':'.m3-card',toc:'.m3-card','friend-site-card':'.fr-site-card'};
 async function waitReady(){await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','public renderer ready');await poll(async()=>await grid.getAttribute('data-studio-layer-ready')==='true','paint layer ready');await layer().waitFor({state:'visible',timeout:20000});assert.equal(await layer().getAttribute('sandbox'),'allow-scripts');assert.ok(await layer().evaluate(el=>el.hasAttribute('credentialless')));}
 async function measured(){
   const slots=frame().locator('[data-studio-native-slot]');
   const inner=await slots.evaluateAll(els=>els.map(slot=>{const s=slot.getBoundingClientRect(),n=slot.querySelector('[data-design-widget]'),r=n?.getBoundingClientRect(),c=n?.firstElementChild?.getBoundingClientRect();return {id:slot.dataset.studioNativeSlot,slotH:s.height,slotW:s.width,markerH:r?.height||0,markerW:r?.width||0,deltaY:(r?.top||0)-s.top,deltaX:(r?.left||0)-s.left,childH:c?.height||0,surplus:s.bottom-(r?.bottom||0)}}));
   const outer=await canvas.locator('.ws-widget[data-studio-widget]').evaluateAll(els=>els.filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).map(e=>({id:e.dataset.studioWidget,...Object.fromEntries(['x','y','width','height'].map(k=>[k,e.getBoundingClientRect()[k]]))})));
   // Playwright cross-frame boundingBox does not apply ancestor CSS zoom to child local rects. Transform independent DOM geometry from the actual iframe screen rect.
   const outerFrame=await layer().evaluate(e=>e.getBoundingClientRect().toJSON());
   const innerViewport=await frame().locator('html').evaluate(()=>({w:innerWidth,h:innerHeight}));
   const sx=outerFrame.width/innerViewport.w,sy=outerFrame.height/innerViewport.h;
   const screen=r=>({x:outerFrame.x+r.x*sx,y:outerFrame.y+r.y*sy,width:r.width*sx,height:r.height*sy});
   const domRect=e=>e.evaluate(el=>el.getBoundingClientRect().toJSON());
   const out=[];for(const row of inner){const host=outer.find(x=>x.id===row.id);if(!host)continue;
     const nativeSlot=frame().locator('[data-studio-native-slot="'+row.id+'"]');
     const slot=screen(await domRect(nativeSlot)),marker=screen(await domRect(nativeSlot.locator('[data-design-widget="'+row.id+'"]')));
     const candidate=nativeSlot.locator(paintedSelectors[row.id]||'.m3-card,.wc3-card').first();
     if(paintedSelectors[row.id])assert.ok(await candidate.count(),row.id+' actual painted card missing');
     const painted=await candidate.count()?screen(await domRect(candidate)):marker;
     const paintStyle=await candidate.count()?await candidate.evaluate(e=>{const s=getComputedStyle(e);return {className:e.className,background:s.backgroundColor,border:s.borderTopWidth,radius:s.borderTopLeftRadius}}):null;
     if(paintedSelectors[row.id])assert.ok(paintStyle&&paintStyle.background!=='rgba(0, 0, 0, 0)'&&parseFloat(paintStyle.radius)>0,row.id+' chosen descendant not painted');
     if(!slot||!marker||!painted)continue;
     out.push({...row,outer:host,slot,marker,painted,paintStyle,screenError:{x:painted.x-host.x,y:painted.y-host.y,h:painted.height-host.height,w:painted.width-host.width}});
   }
   return out;
 }
 async function exact(label,expectedIds){
   await waitReady();
   let read;let gap;
   try{await poll(async()=>{
     const gridReady=await grid.getAttribute('data-studio-layer-ready')==='true';if(!gridReady)return false;
     const unmeasured=await canvas.locator('.wsp-card[data-preview-render="ssr"][data-native-measured="false"]:visible').count();if(unmeasured)return false;
     read=await measured();gap=await grid.evaluate(e=>parseFloat(e.style.getPropertyValue('--ws-native-card-gap'))||0);
     if(!read.length||expectedIds&&!expectedIds.every(id=>read.some(r=>r.id===id)))return false;
     return read.every(r=>r.markerH>0&&Math.min(Math.abs(r.surplus),Math.abs(r.surplus-gap))<=epsilon&&Math.abs(r.deltaY)<=epsilon&&Math.abs(r.deltaX)<=epsilon&&Object.values(r.screenError).every(v=>Math.abs(v)<=epsilon));
   },label+' exact card bounds failed',25000)}catch(e){console.log('FAILED '+label,JSON.stringify({gap,read}));throw e}
   result[label]=read;
   console.log(label,'exact',read.length,'cards, max drift',Math.max(...read.flatMap(r=>[Math.min(Math.abs(r.surplus),Math.abs(r.surplus-gap)),...Object.values(r.screenError).map(Math.abs)])));
   return read;
 }
 async function screenshot(name){await page.evaluate(()=>{document.activeElement?.blur();document.querySelector('.ws-viewport')?.scrollTo(0,0);window.scrollTo(0,0);document.querySelectorAll('.main-content,.content-wrapper').forEach(el=>el.scrollTop=0)});await page.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});}
 await page.setViewportSize({width:1733,height:1484});await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);
 if(process.env.BOUNDS_FINAL_ONLY!=='1'){
 // Actual user layout, unchanged public appearance fields.
 for(const key of ['home','post','friends']){
   await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption(key);
   await exact('real-'+key+'-1733');await screenshot('after-'+key+'-1733');
 }
 // Recreate user's actual full-screen selected-announcement composition.
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');
 await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await poll(async()=>!!(await page.evaluate(()=>document.fullscreenElement)),'actual fullscreen');
 await widget('announcement').click();await wait(inspector);await exact('fullscreen-announcement-inspector');
 await screenshot('after-fullscreen-announcement-1733');
 const aBounds=await widget('announcement').boundingBox(),musicBounds=await widget('music').boundingBox();
 await page.screenshot({path:fileURLToPath(new URL('after-fullscreen-announcement-column.png',proof)),clip:{x:Math.floor(aBounds.x-4),y:Math.floor(aBounds.y-4),width:Math.ceil(aBounds.width+8),height:Math.ceil(musicBounds.y-aBounds.y+82)}});
 await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();await inspector.waitFor({state:'hidden'});
 // Scroll later left-column card into visible center; test actual painted edge, gap and next card.
 const view=canvas.locator('.ws-viewport');await widget('music').scrollIntoViewIfNeeded();
 await view.evaluate(e=>{const w=e.querySelector('[data-studio-widget="music"]');if(w)e.scrollTop+=w.getBoundingClientRect().top-e.getBoundingClientRect().top-40;});
 const later=await exact('fullscreen-scrolled-later-card');
 const first=later.find(r=>r.id==='music'),next=later.find(r=>r.id==='stats');
 assert.ok(first&&next,'expected public left column music/stats');
 const yBottom=first.painted.y+first.painted.height,x=first.painted.x+first.painted.width/2;
 const points=[{x,y:yBottom-1,expected:'music'},{x,y:yBottom+3,expected:null},{x:next.painted.x+next.painted.width/2,y:next.painted.y+1,expected:'stats'}];
 for(const point of points){
  const found=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-studio-widget]')?.dataset.studioWidget??null,point);
  assert.equal(found,point.expected,'painted card edge/gap hit mismatch '+JSON.stringify(point));
 }
 await page.mouse.click(points[0].x,points[0].y);await wait(inspector);assert.equal(await widget('music').getAttribute('aria-pressed'),'true');
 await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();await inspector.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();
 // All eligible cards in each page scope; no persisted or real database writes.
 settings=structuredClone(original);settings.pageWidgets={};
 for(const meta of PAGE_SCOPE_LIST){
   const available=getAvailableWidgetsForScope(meta.key);
   settings.pageWidgets[meta.key]={left:available.filter((_,i)=>i%2===0).map(w=>({id:w.id,slot:'top'})),right:available.filter((_,i)=>i%2===1).map(w=>({id:w.id,slot:'top'}))};
 }
 await page.reload();await wait(canvas);
 for(const meta of PAGE_SCOPE_LIST){
   await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption(meta.key);
   const ids=getAvailableWidgetsForScope(meta.key).map(w=>w.id);
   const read=await exact('all-'+meta.key,ids);for(const r of read)seen.add(r.id);
 }
 assert.equal(seen.size,WIDGET_CATALOG.length);await writeFile(new URL('after-all-scope-metrics.json',proof),JSON.stringify(result,null,2));console.log('PASS all '+seen.size+' exact native cards across 8 scopes');
 // Verify real edge hit testing and cross-column drag, then geometry reflows.
 settings=structuredClone(original);settings.pageWidgets.home={left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'}],right:[{id:'tags',slot:'sticky'}]};
 await page.reload();await wait(canvas);
 let rows=await exact('drag-before',['profile','calendar','tags']);
 const p=rows.find(r=>r.id==='profile');const vr=await canvas.locator('.ws-viewport').boundingBox();
 const clickX=p.painted.x+Math.min(20,p.painted.width/2),clickY=Math.min(p.painted.y+p.painted.height-4,vr.y+vr.height-4);
 assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-studio-widget]')?.dataset.studioWidget,{x:clickX,y:clickY}),'profile','painted bottom edge does not select corresponding shell');
 await page.mouse.click(clickX,clickY);await wait(inspector);assert.equal(await widget('profile').getAttribute('aria-pressed'),'true');
 await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();await inspector.waitFor({state:'hidden'});
 await widget('profile').dragTo(widget('tags'),{sourcePosition:{x:12,y:12},targetPosition:{x:10,y:8}});assert.ok((await order('right')).includes('profile'));
 await exact('drag-after',['profile','calendar','tags']);
 }else{settings=structuredClone(original);settings.pageWidgets.home={left:[{id:'calendar',slot:'top'}],right:[{id:'profile',slot:'top'},{id:'tags',slot:'top'}]};await page.reload();await wait(canvas);}
 // Width, zoom, font changes and fullscreen each invalidate measured geometry.
 for(const w of [1440,2048]){await page.setViewportSize({width:w,height:1000});await exact('viewport-'+w);}
 const zoom=page.getByLabel('画布缩放',{exact:true});await zoom.selectOption('0.65');const scaled=await exact('zoom-65');await page.screenshot({path:fileURLToPath(new URL('after-zoom65.png',proof))});
 const zoomCard=scaled.find(r=>r.id==='calendar');assert.ok(zoomCard);const zx=zoomCard.painted.x+zoomCard.painted.width/2,zy=zoomCard.painted.y+zoomCard.painted.height-1;
 assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-studio-widget]')?.dataset.studioWidget,{x:zx,y:zy}),'calendar','scaled painted bottom hit failed');console.log('ZOOM-PIXEL-EDGE',JSON.stringify({x:zx,y:zoomCard.painted.y+zoomCard.painted.height,host:zoomCard.outer,paint:zoomCard.painted}));await zoom.selectOption('readable');await exact('zoom-restored');
 await page.getByRole('button',{name:'全局主题',exact:true}).click();await wait(inspector);const font=inspector.getByLabel('中文正文字体',{exact:true});const options=await font.locator('option').evaluateAll(els=>els.map(e=>e.value));const old=await font.inputValue();await font.selectOption(options.find(x=>x!==old));await exact('font-changed');
 await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();
 const fs=page.getByRole('button',{name:'全屏编辑',exact:true});await fs.click();await poll(async()=>!!(await page.evaluate(()=>document.fullscreenElement)),'fullscreen');await exact('fullscreen');await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();
 await page.setViewportSize({width:390,height:844});await poll(async()=>await canvas.locator('.ws-viewport').getAttribute('data-device')==='mobile','mobile');
 await exact('mobile-390');await screenshot('after-mobile-390');
 assert.equal(writes,0);assert.deepEqual(leaks,[]);assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
 await writeFile(new URL(process.env.BOUNDS_FINAL_ONLY==='1'?'after-supplemental-metrics.json':'after-metrics.json',proof),JSON.stringify(result,null,2));
 console.log('PASS exact measured native geometry, all scopes, pointer/drag, viewport/zoom/font/fullscreen/mobile, zero writes');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
