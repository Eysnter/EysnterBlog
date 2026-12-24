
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
   if(path==='/_workbench-frame/'&&method==='GET'){assert.equal(u.search,'');if(process.env.REJECT_BROKER==='1')return route.abort();const response=await route.fetch({url:renderer+path});console.log('BROKER GET',response.status(),response.headers()['content-type']);return route.fulfill({response});}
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

const proof=new URL('../../.local/mobile-workshop/',import.meta.url);
const sizes=process.env.MOBILE_QUICK==='1'?[[393,852]]:[[320,640],[360,800],[393,852],[412,922],[430,932]];const results={};
async function previewMenu(pg){const summary=pg.locator('[aria-label="预览设备与缩放"]');if(await summary.isVisible()){if(!(await pg.getByRole('button',{name:'手机视图',exact:true}).isVisible()))await summary.tap();await pg.getByRole('button',{name:'手机视图',exact:true}).waitFor({state:'visible'});}}
async function device(pg,key){await previewMenu(pg);await pg.getByRole('button',{name:key+'视图',exact:true}).tap();const summary=pg.locator('[aria-label="预览设备与缩放"]');if(await summary.isVisible()&&await pg.getByRole('button',{name:'手机视图',exact:true}).isVisible())await summary.tap();}
async function zoom(pg,v){await previewMenu(pg);await pg.getByRole('combobox',{name:'画布缩放'}).selectOption(v);const summary=pg.locator('[aria-label="预览设备与缩放"]');if(await summary.isVisible()&&await pg.getByRole('button',{name:'手机视图',exact:true}).isVisible())await summary.tap();}
async function full(pg){await previewMenu(pg);await pg.getByRole('button',{name:'全屏编辑',exact:true}).tap();await poll(async()=>await pg.evaluate(()=>!!document.fullscreenElement),'real mobile workspace fullscreen');}
async function measure(pg,key){const root=pg.locator('.ws-studio');await poll(async()=>await root.getAttribute('data-public-preview-status')==='ready','public design ready',40000);await pg.waitForTimeout(450);const g=await root.evaluate(e=>{const q=s=>{const a=e.querySelector(s);if(!a)return null;const r=a.getBoundingClientRect(),c=getComputedStyle(a);return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,sw:a.scrollWidth,cw:a.clientWidth,sh:a.scrollHeight,ch:a.clientHeight,scrollLeft:a.scrollLeft,display:c.display,zoom:c.zoom,grid:c.gridTemplateColumns,overflow:c.overflow}};return {window:[innerWidth,innerHeight],docWidth:document.documentElement.scrollWidth,device:e.querySelector('.ws-viewport')?.dataset.device,view:q('.ws-viewport'),paper:q('.ws-paper'),paperWindow:q('.ws-paper-window'),body:q('.ws-body-sample'),center:q('.wsp-live-center'),status:q('.ws-proof'),dimensions:e.querySelector('[data-studio-dimensions]')?.textContent,controls:[...e.querySelectorAll('button,summary')].filter(b=>b.getBoundingClientRect().height>0&&b.getBoundingClientRect().top>=0&&b.getBoundingClientRect().top<250).map(b=>({name:b.getAttribute('aria-label')||b.textContent.trim(),r:b.getBoundingClientRect().toJSON()}))}});const hostFrame=pg.locator('.wsp-live-center');const trust=Number(process.env.MOBILE_DPR||1)>1&&process.env.REJECT_BROKER!=='1';if(trust)await poll(async()=>{const t=await hostFrame.getAttribute('data-workbench-transport');return t==='trusted'},'trusted appearance center');else if(process.env.REJECT_BROKER==='1')await poll(async()=>await hostFrame.getAttribute('data-workbench-transport')==='opaque','rejected broker fallback');const transport=await hostFrame.getAttribute('data-workbench-transport');if(trust){assert.equal(transport,'trusted');assert.equal(await hostFrame.getAttribute('sandbox'),'allow-scripts allow-same-origin');assert.equal(new URL(await hostFrame.getAttribute('src')).origin,front);assert.equal(await hostFrame.evaluate(e=>Boolean(e.contentDocument)),false);assert.ok(await hostFrame.evaluate(e=>e.hasAttribute('credentialless')));}else{assert.notEqual(transport,'trusted');assert.equal(await hostFrame.getAttribute('sandbox'),'allow-scripts');}g.transport=transport;const frame=pg.frameLocator('.wsp-live-center');g.inner=await frame.locator('body').evaluate(e=>{const q=s=>{const a=e.querySelector(s);if(!a)return null;const r=a.getBoundingClientRect(),c=getComputedStyle(a);return {x:r.x,w:r.width,ow:a.offsetWidth,cw:a.clientWidth,sw:a.scrollWidth,display:c.display,max:c.maxWidth,overflow:c.overflow}};return {width:innerWidth,docWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,bodyWidth:e.clientWidth,card:q('.m3-blog-postcard'),main:q('main'),article:q('article'),content:q('.markdown-content'),title:q('h1'),gutter:getComputedStyle(document.documentElement).scrollbarGutter}});results[key]=g;console.log(key,JSON.stringify(g));return g;}
const shot=(pg,name)=>pg.screenshot({path:fileURLToPath(new URL(name+(process.env.MOBILE_DPR?'-dpr'+process.env.MOBILE_DPR:'')+'.png',proof))});
function assertMobile(m,label){assert.ok(m.docWidth<=m.window[0]+1,label+' outer horizontal overflow');assert.equal(m.device,'mobile');assert.ok(m.view.h>=100,label+' canvas unusable');assert.ok(m.inner.docWidth>=m.inner.width-1,label+' embedded gutter consumes '+(m.inner.width-m.inner.docWidth));assert.ok(m.inner.bodyWidth>=m.inner.width-1,label+' body width not using frame');assert.ok(Math.abs(m.inner.width-m.center.cw)<=2,label+' DPR embedded width '+m.inner.width+' not equal intended center '+m.center.cw);assert.ok(m.inner.card?.cw>m.inner.width*.9||m.inner.article?.cw>m.inner.width*.7,label+' native center narrow');}
try{await mkdir(proof,{recursive:true});const pub=(await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json())).appearance_settings;settings=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!==undefined).map(k=>[k,pub[k]]));for(const [w,h] of sizes){const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:Number(process.env.MOBILE_DPR||1),screen:{width:w,height:h}});await ctx.route('**/*',fixtureRoute);const pg=await ctx.newPage();pg.on('console',m=>{if(m.type()==='error'||m.text().startsWith('BROKER_EVENT'))console.log('BROWSER',m.text().slice(0,300))});pg.on('pageerror',e=>console.log('PAGEERROR',e.message));await pg.addInitScript(()=>window.addEventListener('message',e=>{if(e.data?.type?.startsWith?.('workbench-frame:')||e.data?.type?.startsWith?.('studio:'))console.log('BROKER_EVENT',e.origin,e.data.type)}));try{await pg.goto(admin+'/appearance?tab=widgets');await pg.locator('.ws-studio').waitFor({state:'visible'});await device(pg,'手机');let m=await measure(pg,'after-appearance-'+w+'-mobile');if(process.env.REJECT_BROKER==='1'){assert.equal(m.transport,'opaque');assert.ok(m.inner.width>0);console.log('PASS broker unavailable, strict opaque fallback retained');break;}assertMobile(m,w+' home');if(w===393)await shot(pg,'after-appearance-393-mobile');await pg.getByRole('combobox',{name:'页面组件作用域'}).selectOption('post');m=await measure(pg,'after-appearance-'+w+'-post-mobile');assertMobile(m,w+' post');if(w===393)await shot(pg,'after-appearance-393-post-mobile');await pg.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');await device(pg,'桌面');m=await measure(pg,'after-appearance-'+w+'-desktop');assert.ok(m.docWidth<=w+1);const shortcut=pg.getByRole('button',{name:'原寸',exact:true});await shortcut.waitFor({state:'visible'});if(w===393)await shot(pg,'after-appearance-393-desktop');await shortcut.tap();m=await measure(pg,'after-appearance-'+w+'-desktop-original');assert.ok(m.paper.w>=1200&&m.view.sw>m.view.cw,w+' original desktop cannot pan');await pg.locator('.ws-viewport').evaluate(e=>e.scrollLeft=440);assert.ok(await pg.locator('.ws-viewport').evaluate(e=>e.scrollLeft)>0);if(w===393)await shot(pg,'after-appearance-393-desktop-pan');await device(pg,'手机');await zoom(pg,'readable');await full(pg);m=await measure(pg,'after-appearance-'+w+'-full');assertMobile(m,w+' fullscreen');assert.ok(m.status.bottom<=h+1,w+' footer clipped');if(w===393)await shot(pg,'after-appearance-393-full');const library=pg.getByRole('button',{name:'组件库',exact:true});await library.tap();const lib=pg.locator('.ws-library');await lib.waitFor({state:'visible'});await lib.getByRole('button',{name:'关闭组件库',exact:true}).tap();await previewMenu(pg);await pg.getByRole('button',{name:'退出全屏编辑',exact:true}).tap();await poll(async()=>!(await pg.evaluate(()=>!!document.fullscreenElement)),'exit fullscreen');const more=pg.locator('[aria-label="更多外观操作"]');if(await more.isVisible()){await more.tap();await pg.getByRole('button',{name:'撤销',exact:true}).waitFor({state:'visible'});await more.tap();}
 if(w===393){
 // Normal phone workflow: cross-page library search, property inspector, draft Undo, save/reload, page/theme quick access.
 await pg.getByRole('combobox',{name:'页面组件作用域'}).selectOption('friends');await pg.getByRole('button',{name:'组件库',exact:true}).tap();const lib=pg.locator('.ws-library');await lib.getByRole('searchbox',{name:'搜索可用组件'}).fill('技能统计');await pg.setViewportSize({width:w,height:h-250});await pg.waitForTimeout(350);assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth)<=w,'search reduced viewport horizontal overflow');await pg.setViewportSize({width:w,height:h});const foreign=lib.locator('[data-library-widget="skill-summary"]');await foreign.waitFor({state:'visible'});await foreign.tap();const card=pg.locator('[data-studio-widget="skill-summary"]');await card.waitFor({state:'attached'});await pg.getByRole('button',{name:'组件属性',exact:true}).tap();const ins=pg.locator('.ws-inspector');await ins.waitFor({state:'visible'});await pg.waitForTimeout(250);if(!(await ins.innerText()).includes('技能统计')){await ins.getByRole('button',{name:'关闭属性',exact:true}).tap();await pg.getByRole('button',{name:'组件库',exact:true}).tap();await lib.getByRole('searchbox',{name:'搜索可用组件'}).fill('技能统计');await foreign.tap();await pg.getByRole('button',{name:'组件属性',exact:true}).tap();}assert.match(await ins.innerText(),/技能统计/);const move=ins.getByRole('button',{name:/移到右栏|移到左栏/});await move.first().click();await ins.getByRole('button',{name:'关闭属性',exact:true}).tap();await more.tap();const undo=pg.getByRole('button',{name:'撤销',exact:true});assert.ok(await undo.isEnabled());await undo.tap();if(await pg.getByRole('button',{name:'撤销',exact:true}).isVisible())await more.tap();
 await pg.getByRole('button',{name:'页面布局',exact:true}).tap();await ins.waitFor({state:'visible'});await ins.getByRole('button',{name:'关闭属性',exact:true}).tap();await pg.getByRole('button',{name:'全局主题',exact:true}).tap();await ins.waitFor({state:'visible'});await ins.getByRole('button',{name:'关闭属性',exact:true}).tap();const save=pg.getByRole('button',{name:'保存配置',exact:true}).filter({visible:true});const saving=pg.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));await save.click();await saving;assert.ok([...settings.pageWidgets.friends.left,...settings.pageWidgets.friends.right].some(x=>x.id==='skill-summary'),'mock save lost foreign widget');await pg.reload();await pg.locator('.ws-studio').waitFor({state:'visible'});await pg.getByRole('combobox',{name:'页面组件作用域'}).selectOption('friends');await pg.locator('[data-studio-widget="skill-summary"]').waitFor({state:'attached'});await shot(pg,'after-appearance-393-saved-workflow');
 }}finally{await ctx.unrouteAll({behavior:'ignoreErrors'});await ctx.close();}}
 await writeFile(new URL('after-appearance'+(process.env.MOBILE_DPR?'-dpr'+process.env.MOBILE_DPR:'')+'.json',proof),JSON.stringify(results,null,2));assert.equal(writes,process.env.REJECT_BROKER==='1'?0:1);assert.deepEqual(mutations,[]);assert.deepEqual(leaks,[]);console.log('PASS mobile Appearance home/post full width no redundant gutter, desktop original scroll, fullscreen and panels');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}