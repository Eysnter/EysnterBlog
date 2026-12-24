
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

const proof=new URL('../../.local/studio-stage-audit/',import.meta.url);
const results={};
const studio=page.locator('.ws-studio'),paper=canvas.locator('.ws-paper'),viewport=canvas.locator('.ws-viewport');
const field=name=>inspector.getByLabel(name,{exact:true});
const full=page.getByRole('button',{name:'全屏编辑',exact:true});
const closeFull=()=>page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();
const center=()=>canvas.frameLocator('.wsp-live-center');
const ready=async()=>{await poll(async()=>await studio.getAttribute('data-public-preview-status')==='ready','public design ready',45000);await poll(async()=>await canvas.locator('.ws-page-grid').getAttribute('data-studio-layer-ready')==='true','native layer ready',45000);};
const contextOf=async(kind,name)=>{await (kind==='article'?canvas.locator('.ws-body-label'):page.getByRole('button',{name,exact:true})).click();await wait(inspector);assert.equal(await studio.getAttribute('data-studio-context'),kind);};
const range=async(n,v)=>{await field(n).fill(String(v));await poll(async()=>await field(n).inputValue()===String(v),'range '+n);await ready();};
async function geometry(label){
 await page.waitForTimeout(400);
 const m=await paper.evaluate(e=>{const q=s=>e.querySelector(s)?.getBoundingClientRect().toJSON(),vv=e.parentElement,cs=getComputedStyle(e),g=e.querySelector('.ws-page-grid');const z=Number(cs.zoom)||1;return {logical:Number(e.dataset.logicalWidth),logicalHeight:Number(e.dataset.logicalHeight),width:e.getBoundingClientRect().width,actualZoom:z,viewport:vv.clientWidth,viewScrollWidth:vv.scrollWidth,grid:q('.ws-page-grid'),body:q('.ws-body-sample'),left:q('[data-studio-column=left]'),right:q('[data-studio-column=right]'),limit:cs.getPropertyValue('--ws-page-limit').trim(),sidebar:cs.getPropertyValue('--ws-sidebar-size').trim(),gridTemplate:getComputedStyle(g).gridTemplateColumns,single:e.dataset.single,device:vv.dataset.device}});
 assert.ok(Number.isFinite(m.logical)&&m.logical>=390,label+' logical geometry missing');
 if(m.device==='desktop')assert.ok(m.logical>=1366,label+' desktop squeezed by editor chrome');
 results[label]=m;console.log(label,JSON.stringify({logical:m.logical,zoom:m.actualZoom,viewport:m.viewport,width:m.width,grid:m.grid?.width,body:m.body?.width,columns:m.gridTemplate,limit:m.limit}));
 return m;
}
const sameLogical=(a,b,label)=>{assert.equal(a.logical,b.logical,label+' changed logical width');const aa=a.gridTemplate.split(' ').map(parseFloat),bb=b.gridTemplate.split(' ').map(parseFloat);assert.equal(aa.length,bb.length);assert.ok(aa.every((v,i)=>Math.abs(v-bb[i])<1),label+' reflowed semantic grid');};
async function postMetrics(label,expected){
 const f=center(),list=f.locator('.m3e-post-list');
 await poll(async()=>await list.count()===1,'native article list missing',30000);
 const met=await list.evaluate(e=>{const s=getComputedStyle(e);const cards=[...e.querySelectorAll('.m3-blog-postcard')].slice(0,10).map(c=>{const r=c.getBoundingClientRect(),cover=c.querySelector('.m3-blog-postcard__cover'),body=c.querySelector('.m3-blog-postcard__body'),cr=cover?.getBoundingClientRect(),br=body?.getBoundingClientRect(),cs=getComputedStyle(c);return {x:r.x,y:r.y,w:r.width,h:r.height,dir:cs.flexDirection,cover:cr&&{x:cr.x,y:cr.y,w:cr.width,h:cr.height},body:br&&{x:br.x,y:br.y,w:br.width,h:br.height}}});return {cls:e.className,display:s.display,columns:s.gridTemplateColumns,rows:s.gridAutoRows,frameWidth:innerWidth,cards}});
 assert.ok(met.cards.length>1,label+' no real preview article cards');
 assert.equal(met.cls.includes('--grid'),expected==='grid',label+' response layout flag');
 const first=met.cards[0];assert.ok(first.w>80&&first.h>30,label+' article collapsed');
 // Pairwise intersection area detects unsafe 8px row overlap even if class/DOM present.
 for(let i=0;i<met.cards.length;i++)for(let j=i+1;j<met.cards.length;j++){const a=met.cards[i],b=met.cards[j],ix=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),iy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);assert.ok(ix<=1||iy<=1,label+' article cards overlap '+i+'/'+j);}
 if(expected==='list')assert.ok(met.cards.every(c=>Math.abs(c.x-first.x)<2),label+' list columns unexpectedly changed');
 results[label]=met;console.log(label,JSON.stringify({display:met.display,columns:met.columns,rows:met.rows,frameWidth:met.frameWidth,first:met.cards[0]}));return met;
}
const shot=name=>page.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});

try{
 await mkdir(proof,{recursive:true});
 const pub=(await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json())).appearance_settings;
 settings=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!==undefined).map(k=>[k,pub[k]]));
 settings.layout={...settings.layout,pageWidthDual:128,pageWidthSingle:109,sidebarWidth:17.5,listMode:'list'};settings.sidebar={...settings.sidebar,enable:true,arrangement:'dual'};
 await page.setViewportSize({width:1600,height:1000});await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);await ready();
 const preset=page.getByRole('combobox',{name:'预览视口尺寸'});
 const history=page.locator('.appearance-page');
 const base=Number(await history.getAttribute('data-undo-depth'));
 for(const [value,w,h] of [['1366x768',1366,768],['2048x1152',2048,1152],['2560x1440',2560,1440]]){
  await preset.selectOption(value);const g=await geometry('preset-'+value);assert.equal(g.logical,w);assert.equal(g.logicalHeight,h);await postMetrics('preset-list-'+value,'list');assert.equal(Number(await history.getAttribute('data-undo-depth')),base);await shot('preset-'+value);
 }
 await preset.selectOption('1366x768');await page.locator('.ws-zoom').selectOption('1');const fixed=await geometry('preset-1366-original');assert.ok(fixed.viewScrollWidth>fixed.viewport);
 const viewportH=await viewport.evaluate(e=>e.getBoundingClientRect().height);assert.ok(viewportH<=768+1,'fixed viewport height not honored');await viewport.evaluate(e=>e.scrollTop=400);assert.ok(await viewport.evaluate(e=>e.scrollTop)>0,'fixed viewport cannot vertical scroll');
 const frame=canvas.locator('.wsp-live-center');assert.equal(await frame.getAttribute('sandbox'),'allow-scripts');assert.ok(await frame.evaluate(e=>e.hasAttribute('credentialless')));assert.equal(await center().locator('script').count(),1);
 await page.locator('.ws-zoom').selectOption('fit');await geometry('preset-fit');
 await preset.selectOption('auto');await page.locator('.ws-zoom').selectOption('readable');
 // Keypress rapid focus restoration, and undo actual settings rather than device.
 await libraryToggle.focus();await page.keyboard.press('Enter');await wait(library);await page.keyboard.press('Escape');assert.equal(await libraryToggle.evaluate(e=>e===document.activeElement),true);
 await contextOf('page','页面布局');await range('侧栏宽度',20);const changed=await geometry('undo-before');assert.equal(Number(await history.getAttribute('data-undo-depth')),base+1);
 await page.getByRole('button',{name:'撤销',exact:true}).click();await poll(async()=>await field('侧栏宽度').inputValue()==='17.5','undo range');const undone=await geometry('undo-after');assert.ok(undone.left.width/undone.actualZoom<changed.left.width/changed.actualZoom);
 await page.getByRole('button',{name:'重做',exact:true}).click();await poll(async()=>await field('侧栏宽度').inputValue()==='20','redo range');await page.getByRole('button',{name:'撤销',exact:true}).click();
 await closePanels();await page.setViewportSize({width:390,height:844});await poll(async()=>await viewport.getAttribute('data-device')==='mobile','mobile device');await preset.selectOption('430x932');const m=await geometry('preset-mobile430');assert.equal(m.logical,430);assert.equal(m.logicalHeight,932);await postMetrics('preset-mobile-list','list');await shot('preset-mobile430');
 await preset.selectOption('auto');await geometry('preset-mobile-auto');assert.equal(Number(await history.getAttribute('data-undo-depth')),base);
 assert.equal(writes,0);assert.deepEqual(mutations,[]);assert.deepEqual(leaks,[]);
 await writeFile(new URL('after-preset-metrics.json',proof),JSON.stringify(results,null,2));console.log('PASS actual preset width/height, horizontal and vertical scroll, sandbox, undo/redo and keyboard, mobile');
}catch(e){await writeFile(new URL('after-preset-partial.json',proof),JSON.stringify(results,null,2));await shot('preset-failure');throw e;}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
