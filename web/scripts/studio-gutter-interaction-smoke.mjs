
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

const proof=new URL('../../.local/studio-gutter-audit/',import.meta.url);
const results={}; const studio=page.locator('.ws-studio'),paper=canvas.locator('.ws-paper'),viewport=canvas.locator('.ws-viewport'),preset=page.getByRole('combobox',{name:'预览视口尺寸'}),zoom=page.locator('.ws-zoom');
const shot=label=>page.screenshot({path:fileURLToPath(new URL(label+'.png',proof))});
async function measure(label, screenshot=true){
 await page.waitForTimeout(450);
 const m=await studio.evaluate(s=>{const q=sel=>{const e=s.querySelector(sel);if(!e)return null;const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,clientWidth:e.clientWidth,clientHeight:e.clientHeight,scrollWidth:e.scrollWidth,scrollHeight:e.scrollHeight,padding:cs.padding,margin:cs.margin,maxWidth:cs.maxWidth,maxHeight:cs.maxHeight,zoom:cs.zoom,display:cs.display,minHeight:cs.minHeight}};const p=s.querySelector('.ws-paper');return {screen:[innerWidth,innerHeight],full:!!document.fullscreenElement,logical:[+p.dataset.logicalWidth,+p.dataset.logicalHeight],studio:q('.ws-desk'),canvas:q('.ws-canvas'),viewport:q('.ws-viewport'),paper:q('.ws-paper'),grid:q('.ws-page-grid'),body:q('.ws-body-sample'),proof:q('.ws-proof'),footer:q('.ws-breakpoint'),library:q('.ws-library'),inspector:q('.ws-inspector'),text:s.querySelector('.ws-proof')?.textContent,root:s.getBoundingClientRect().toJSON()}});
 m.outerGutter={left:m.paper.x-m.viewport.x,right:m.viewport.right-m.paper.right};m.innerGutter={left:m.grid.x-m.paper.x,right:m.paper.right-m.grid.right};m.bottomFree=m.root.bottom-(m.proof?.bottom??m.viewport.bottom);
 results[label]=m;console.log(label,JSON.stringify({logical:m.logical,view:[m.viewport.w,m.viewport.h],paper:[m.paper.w,m.paper.h],grid:m.grid.w,outer:m.outerGutter,inner:m.innerGutter,bottom:m.bottomFree,footer:m.footer,proof:m.proof}));if(screenshot)await shot(label);await writeFile(new URL((process.env.PHASE||'before')+'-metrics.json',proof),JSON.stringify(results,null,2));return m;
}
try{
 await mkdir(proof,{recursive:true});
 const pub=(await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json())).appearance_settings;
 settings=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!=undefined).map(k=>[k,pub[k]]));
 await page.setViewportSize({width:2048,height:1280});await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);await poll(async()=>await studio.getAttribute('data-public-preview-status')==='ready','public ready',45000);
 await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await preset.selectOption('1920x1080');await zoom.selectOption('readable');
 const base=await measure('supp-full-focus');assert.ok(base.grid.x>=base.viewport.x-1&&base.grid.right<=base.viewport.right+1);assert.ok(base.grid.w/base.viewport.w>.9);assert.equal(base.bottomFree,0);
 assert.equal(await zoom.locator('option:checked').innerText(),'自动适配');
 await zoom.selectOption({label:'跟随分辨率'});const dev=await measure('supp-full-device');assert.equal(dev.logical[0],1920);assert.ok(dev.paper.x>=dev.viewport.x-1&&dev.paper.right<=dev.viewport.right+1);assert.equal(dev.bottomFree,0);
 assert.match(dev.text,/跟随分辨率/);
 await page.getByRole('button',{name:'页面布局',exact:true}).click();await wait(inspector);
 const geometry=inspector.getByRole('button',{name:'容器与侧栏',exact:true});if(await geometry.getAttribute('aria-expanded')!=='true')await geometry.click();
 const width=inspector.getByRole('slider',{name:'双侧栏页面最大宽度',exact:true}),original=await width.inputValue();
 const narrow=await measure('resolution-width-before',false);
 await width.fill(String(Number(original)>85?80:94));
 const changed=await measure('resolution-width-changed');
 assert.deepEqual(changed.logical,narrow.logical);assert.ok(Math.abs(changed.paper.w-narrow.paper.w)<1);assert.ok(Math.abs(changed.grid.w-narrow.grid.w)>40);assert.ok(Math.abs(changed.innerGutter.left-narrow.innerGutter.left)>20);assert.equal(changed.bottomFree,0);
 await width.fill(original);await closePanels();
 await zoom.selectOption('readable');await page.getByRole('button',{name:'页面布局',exact:true}).click();await wait(inspector);const ins=await measure('supp-full-inspector-focus');assert.ok(ins.inspector.w>0);assert.ok(ins.grid.x>=ins.viewport.x-1&&ins.grid.right<=ins.viewport.right+1);await libraryToggle.click();await wait(library);const both=await measure('supp-full-both-focus');assert.ok(both.library.w>0&&both.inspector.w===0);assert.equal(both.logical[0],1920);assert.ok(both.grid.x>=both.viewport.x-1&&both.grid.right<=both.viewport.right+1);
 await closePanels();await viewport.evaluate(e=>e.scrollTop=500);assert.ok(await viewport.evaluate(e=>e.scrollTop)>400);await shot('supp-full-focus-scroll');
 await viewport.evaluate(e=>e.scrollTop=0);await canvas.locator('[data-studio-widget=announcement]').click();await wait(inspector);assert.equal(await studio.getAttribute('data-studio-context'),'widget');await closePanels();await canvas.locator('.ws-body-label').click();await wait(inspector);assert.equal(await studio.getAttribute('data-studio-context'),'article');await closePanels();
 await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();await page.setViewportSize({width:390,height:844});await preset.selectOption('auto');await page.getByRole('button',{name:'手机视图',exact:true}).click();await zoom.selectOption('readable');const mob=await measure('supp-mobile');assert.equal(mob.logical[0],390);assert.ok(mob.grid.x>=mob.viewport.x-1&&mob.grid.right<=mob.viewport.right+1);
 assert.equal(writes,0);assert.deepEqual(mutations,[]);assert.deepEqual(leaks,[]);console.log('PASS exact device, focused area, both panels, scroll, selection, responsive');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}