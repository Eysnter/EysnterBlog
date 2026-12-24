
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
 const paintedSelectors={announcement:'.m3-card',profile:'.m3-profile', 'latest-moments':'.m3-card',toc:'.m3-card','friend-site-card':'.fr-site-card'};
 async function waitReady(){await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','public renderer ready');await poll(async()=>await grid.getAttribute('data-studio-layer-ready')==='true','paint layer ready');await layer().waitFor({state:'visible',timeout:20000});assert.equal(await layer().getAttribute('sandbox'),'allow-scripts');assert.ok(await layer().evaluate(el=>el.hasAttribute('credentialless')));}
 async function measured(){
   const slots=frame().locator('[data-studio-native-slot]');
   const inner=await slots.evaluateAll(els=>els.map(slot=>{const s=slot.getBoundingClientRect(),n=slot.querySelector('[data-design-widget]'),r=n?.getBoundingClientRect(),c=n?.firstElementChild?.getBoundingClientRect();return {id:slot.dataset.studioNativeSlot,slotH:s.height,slotW:s.width,markerH:r?.height||0,markerW:r?.width||0,deltaY:(r?.top||0)-s.top,deltaX:(r?.left||0)-s.left,childH:c?.height||0,surplus:s.bottom-(r?.bottom||0)}}));
   const outer=await canvas.locator('.ws-widget[data-studio-widget]').evaluateAll(els=>els.filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).map(e=>({id:e.dataset.studioWidget,...Object.fromEntries(['x','y','width','height'].map(k=>[k,e.getBoundingClientRect()[k]]))})));
   const out=[];for(const row of inner){const host=outer.find(x=>x.id===row.id);if(!host)continue;
     const nativeSlot=frame().locator('[data-studio-native-slot="'+row.id+'"]');
     const slot=await nativeSlot.boundingBox(),marker=await nativeSlot.locator('[data-design-widget="'+row.id+'"]').boundingBox();
     const candidate=nativeSlot.locator(paintedSelectors[row.id]||'.m3-card,.wc3-card').first();
     if(paintedSelectors[row.id])assert.ok(await candidate.count(),row.id+' actual painted card missing');
     const painted=await candidate.count()?await candidate.boundingBox():marker;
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
 await page.setViewportSize({width:1733,height:1484});
 for(const width of [14,18,22]){
   settings=structuredClone(original);settings.theme={...settings.theme,defaultMode:'dark'};settings.fonts={...settings.fonts,baseFontSize:20};settings.layout={...settings.layout,sidebarWidth:width};
   await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);
   for(const key of ['home','post']){await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption(key);await exact('dark-font20-sidebar'+width+'-'+key,key==='home'?['announcement']:['toc']);}
 }
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');await exact('before-add');
 await page.getByRole('button',{name:'组件库',exact:true}).click();await wait(library);await library.locator('[data-library-widget="quote"]').click();await wait(widget('quote'));await exact('after-add-quote',['announcement','quote']);
 await widget('quote').click();await wait(inspector);await inspector.getByRole('button',{name:'移除组件',exact:true}).click();await poll(async()=>!(await widget('quote').count()),'quote removed');
 await exact('after-remove-quote',['announcement']);assert.equal(writes,0);assert.deepEqual(leaks,[]);assert.deepEqual(mutations,[]);
 await writeFile(new URL('after-dark-width-metrics.json',proof),JSON.stringify(result,null,2));console.log('PASS dark font20 actual long announcement / TOC widths and add/remove stable alignment');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
