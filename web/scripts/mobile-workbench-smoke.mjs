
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

const proof=new URL('../../.local/mobile-workbench/',import.meta.url);await mkdir(proof,{recursive:true});const results={};
try{
 for(const [w,h] of [[320,844],[360,844],[390,844],[430,932],[820,1180],[844,390],[1600,1000]]){
 const mobile=w<1024;const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});await ctx.route('**/*',fixtureRoute);const p=await ctx.newPage();
 await p.goto(admin+'/appearance?tab=widgets');await p.locator('.ws-studio').waitFor({state:'visible',timeout:20000});await p.waitForTimeout(250);
 const layout=()=>p.evaluate(()=>{const q=s=>{const e=document.querySelector(s);const r=e?.getBoundingClientRect();return r&&{x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,scrollW:e.scrollWidth,clientW:e.clientWidth};};return {rootW:document.documentElement.scrollWidth,studio:q('.ws-studio'),command:q('.ws-command'),viewport:q('.ws-viewport'),desk:q('.ws-desk'),controls:[...document.querySelectorAll('.ws-command button,.ws-command select,.ws-command summary')].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height&&e.checkVisibility()&&(!e.closest('details:not([open])')||e.tagName==='SUMMARY')).map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),...e.getBoundingClientRect().toJSON()}))};});
 const base=await layout();results[w+'x'+h]={base};
 const check=m=>{assert.ok(m.rootW<=w+1,'workbench horizontal document overflow');const a=m.controls;for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const x=Math.min(a[i].right,a[j].right)-Math.max(a[i].left,a[j].left),y=Math.min(a[i].bottom,a[j].bottom)-Math.max(a[i].top,a[j].top);assert.ok(x<=1||y<=1,'toolbar overlap: '+a[i].label+' / '+a[j].label);}};
 await p.getByRole('button',{name:'列表编排',exact:true}).click();await p.locator('.pwm-board').waitFor();
 const cards=await p.locator('.pwm-card-compact').evaluateAll(es=>es.map(e=>({w:e.clientWidth,scroll:e.scrollWidth,nameW:e.querySelector('.pwm-compact-name')?.clientWidth,nameScroll:e.querySelector('.pwm-compact-name')?.scrollWidth,ctrlW:e.querySelector('.pwm-compact-right')?.getBoundingClientRect().width})));
 results[w+'x'+h].cards=cards;for(const c of cards){assert.ok(c.nameW>0,'component name collapsed to zero width at '+w);assert.ok(c.scroll<=c.w+1,'row controls overflow '+w);assert.ok(c.nameW>=c.nameScroll-1,'component name ellipsized by actions');}
 check(base);await p.screenshot({path:fileURLToPath(new URL('after-'+w+'-list.png',proof))});
 await p.getByRole('button',{name:'可视画布',exact:true}).click();await p.locator('.ws-studio').waitFor();await p.getByRole('button',{name:'组件库',exact:true}).click();await p.locator('.ws-library').waitFor({state:'visible'});
 const lib=await p.locator('.ws-library').boundingBox();assert.ok(lib.x>=0&&lib.x+lib.width<=w+1,'library outside viewport');await p.screenshot({path:fileURLToPath(new URL('after-'+w+'-library.png',proof))});await p.getByRole('button',{name:'关闭组件库',exact:true}).click();
 await p.getByRole('button',{name:'组件属性',exact:true}).click();await p.locator('.ws-inspector').waitFor({state:'visible'});
 const ins=await p.locator('.ws-inspector').boundingBox();assert.ok(ins.x>=0&&ins.x+ins.width<=w+1,'inspector outside viewport');await p.screenshot({path:fileURLToPath(new URL('after-'+w+'-inspector.png',proof))});await p.getByRole('button',{name:'关闭属性',exact:true}).click();await p.screenshot({path:fileURLToPath(new URL('after-'+w+'-canvas.png',proof))});
 await ctx.unrouteAll({behavior:'ignoreErrors'});await ctx.close();console.log('PASS geometry',w,h);
 }
 await writeFile(new URL('after-metrics.json',proof),JSON.stringify(results,null,2));assert.equal(writes,0);assert.deepEqual(mutations,[]);assert.deepEqual(leaks,[]);
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
