
import assert from 'node:assert/strict';
import sharp from 'sharp';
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
let realPublicTitles=[],realPublicName='',originalAvatar='';
const mutations=[],leaks=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:1});
const page=await context.newPage();
page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message)});page.on('request',q=>{if(q.url().includes('/proxy/oss/'))console.log('avatar request',q.method())});page.on('response',q=>{if(q.url().includes('/proxy/oss/'))console.log('avatar response',q.status(),q.headers()['content-type'],q.headers()['content-length'])});page.on('requestfailed',q=>{if(q.url().includes('/proxy/oss/'))console.log('avatar failed',q.failure())});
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
         try{const doc=dom.window.document;const avatar=doc.querySelector('[data-design-widget=profile] .m3-profile img');if(avatar?.getAttribute('src'))originalAvatar=new URL(avatar.getAttribute('src'),front).href;realPublicTitles=[...doc.querySelectorAll('.m3-blog-postcard__title')].map(e=>e.textContent.replace(/\s+/g,' ').trim().slice(0,200)).filter(Boolean);const brand=doc.querySelector('#navbar a[href="/"],#navbar a[href="https://blog.eysnter.cn/"],#navbar div > a.group');realPublicName=(brand?.querySelector('span.text-lg')?.textContent||brand?.textContent||'').replace(/\s+/g,' ').trim().slice(0,120);}finally{dom.window.close();}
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
 if(path.startsWith('/api/v1/proxy/oss/')){ const expected=originalAvatar?new URL(originalAvatar).pathname.replace('/media/assets/','/api/v1/proxy/oss/').replace(/\/$/,''):'';const h=await req.allHeaders();assert.equal(path,expected,'unexpected asset proxy request');assert.equal(method,'GET');assert.ok(!h.cookie&&!h.authorization&&!u.search,'credentials or query on public avatar request');console.log('avatar route allowed',path===expected);return route.continue(); }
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


const proof=new URL('../../.local/mobile-workbench/',import.meta.url);await mkdir(proof,{recursive:true});
const initial={sidebar:{profileCardStyle:'reference'},layout:{sidebarWidth:18},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'categories',slot:'sticky',collapseAfter:8},{id:'announcement',slot:'top'}],right:[{id:'tags',slot:'sticky',collapseAfter:6}]},post:{left:[{id:'categories',slot:'sticky',collapseAfter:9}],right:[{id:'toc',slot:'sticky'}]}}};settings=structuredClone(initial);
const touch=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});await touch.route('**/*',fixtureRoute);const p=await touch.newPage();
const st=p.locator('.ws-studio'),ins=p.locator('.ws-inspector'),cr=p.locator('.ws-canvas');
const hist=p.locator('.appearance-page');const shot=n=>p.screenshot({path:fileURLToPath(new URL('final-'+n+'.png',proof))});
const ready=()=>poll(async()=>await st.getAttribute('data-public-preview-status')==='ready','real preview ready',45000);
const modal=()=>p.locator('dialog[open][data-appearance-confirmation]');
const touchable=async loc=>{await loc.scrollIntoViewIfNeeded();const b=await loc.boundingBox();assert.ok(b&&b.height>=43,'touch control under 44px '+JSON.stringify(b));return b;};
async function verifyDialog(){await modal().waitFor({state:'visible'});const b=await modal().boundingBox();assert.ok(b.x>=0&&b.x+b.width<=391&&b.y>=0&&b.y+b.height<=845,'dialog outside actual mobile viewport');const btn=modal().getByRole('button',{name:'恢复默认',exact:true});const bb=await btn.boundingBox();assert.ok(await p.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('dialog[open]'),{x:bb.x+bb.width/2,y:bb.y+bb.height/2}),'reset dialog occluded');return btn;}
try{
 await p.goto(admin+'/appearance?tab=widgets');await st.waitFor({state:'visible'});await ready();const center=cr.frameLocator('.wsp-live-center');await center.locator('.m3-blog-postcard').first().waitFor({state:'visible',timeout:30000});await p.waitForTimeout(400);
 const first=await cr.locator('.ws-viewport').evaluate(e=>({device:e.dataset.device,logical:Number(e.querySelector('.ws-paper').dataset.logicalWidth),viewportWidth:e.clientWidth,viewportBottom:e.getBoundingClientRect().bottom,deskBottom:e.closest('.ws-desk').getBoundingClientRect().bottom,containerBottom:e.closest('.content-wrapper').getBoundingClientRect().bottom}));assert.equal(first.device,'mobile');assert.equal(first.logical,390);assert.ok(first.deskBottom<=first.containerBottom+2,'bottom footer is clipped');await shot('390-canvas');console.log('390 geometry',first);
 await p.getByRole('button',{name:'组件属性',exact:true}).tap();await ins.waitFor({state:'visible'});
 assert.equal(await ins.getByRole('button',{name:/容器与侧栏|卡片与交互|色彩与明暗|壁纸/}).count(),0,'widget exposes global settings');assert.equal(await ins.getByRole('button',{name:'组件设置',exact:true}).getAttribute('aria-expanded'),'true');
 const styles=ins.locator('[data-style-kind="profile"]');await styles.first().waitFor({state:'visible'});await poll(async()=>await styles.locator('img[data-public-avatar-src]').count()===4&&await styles.locator('img[data-public-avatar-src]').evaluateAll(es=>es.every(e=>e.complete&&e.naturalWidth>0)),'all four actual profile thumbnails decoded',40000);await ins.locator('[data-style-kind="profile"][data-style-value="minimal"]').tap();
 const dr=ins.locator('.ws-default-row').filter({has:p.locator('button[aria-label*="资料卡样式"]')});await dr.waitFor({state:'visible'});assert.equal(await dr.getAttribute('data-saved-dirty'),'true');await touchable(dr.locator('button'));await shot('390-widget-default');
 const reset=ins.locator('.ws-component-reset');await touchable(reset);await reset.tap();let confirm=await verifyDialog();await shot('390-component-reset-dialog');await modal().getByRole('button',{name:'取消',exact:true}).tap();assert.equal(await ins.locator('[data-style-value="minimal"]').getAttribute('aria-pressed'),'true');
 await reset.tap();confirm=await verifyDialog();await confirm.tap();assert.equal(await ins.locator('[data-style-value="shirone"]').getAttribute('aria-pressed'),'true');
 await p.getByRole('button',{name:'撤销',exact:true}).tap();assert.equal(await ins.locator('[data-style-value="minimal"]').getAttribute('aria-pressed'),'true');await p.getByRole('button',{name:'重做',exact:true}).tap();assert.equal(await ins.locator('[data-style-value="shirone"]').getAttribute('aria-pressed'),'true');
 await ins.getByRole('button',{name:'关闭属性',exact:true}).tap();
 await p.getByRole('button',{name:'页面布局',exact:true}).tap();await ins.waitFor({state:'visible'});await poll(async()=>await st.getAttribute('data-studio-context')==='page','page context');assert.ok((await ins.innerText()).includes('全站通用设置'));assert.ok(await ins.locator('.ws-complete-settings').count());const side=ins.getByLabel('侧栏宽度',{exact:true});await side.fill('20');const sideDefault=ins.locator('[data-default-field="侧边栏列宽"]');await touchable(sideDefault.locator('button'));assert.equal(await sideDefault.getAttribute('data-saved-dirty'),'true');await shot('390-global-sheet');await sideDefault.locator('button').tap();assert.equal(await sideDefault.getAttribute('data-at-default'),'true');
 await ins.getByRole('button',{name:'关闭属性',exact:true}).tap();
 await p.getByRole('button',{name:'列表编排',exact:true}).tap();await p.locator('.pwm-board').waitFor();await shot('390-list');
 const row=p.locator('.pwm-card-compact').filter({hasText:'分类'}).first();await row.waitFor();const move=row.locator('button[title="移到右栏"]');if(await move.count()){await touchable(move);await move.tap();}else {const moveAlt=row.locator('.pwm-mini-btn:not(.pwm-widget-settings)').first();await touchable(moveAlt);await moveAlt.tap();}
 // Scoped layout reset is only inside the current page menu.
 await p.locator('.pwm-layout-menu summary').tap();const resetPage=p.locator('.pwm-layout-menu').getByRole('button',{name:'恢复本页布局'});await resetPage.waitFor();await resetPage.tap();const yes=await verifyDialog();await yes.tap();
 assert.equal(writes,0);const saved=p.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));await p.getByRole('button',{name:'保存配置',exact:true}).tap();await saved;assert.equal(writes,1);
 const expected=DEFAULT_PAGE_WIDGETS.home;const actual=settings.pageWidgets.home;assert.deepEqual(actual.left.map(x=>x.id),expected.left.map(x=>x.id));assert.deepEqual(actual.right.map(x=>x.id),expected.right.map(x=>x.id));assert.equal([...actual.left,...actual.right].find(x=>x.id==='categories').collapseAfter,8);assert.equal(settings.pageWidgets.post.left.find(x=>x.id==='categories').collapseAfter,9);assert.equal(settings.sidebar.profileCardStyle,'shirone');
 await p.getByRole('button',{name:'可视画布',exact:true}).tap();await ready();
 await p.getByRole('button',{name:'桌面视图',exact:true}).tap();assert.equal(await cr.locator('.ws-viewport').getAttribute('data-device'),'desktop');await p.locator('.ws-zoom').selectOption('1');await poll(async()=>await cr.locator('.ws-viewport').evaluate(e=>e.scrollWidth>e.clientWidth),'desktop original scroll');await cr.locator('.ws-viewport').evaluate(e=>e.scrollLeft=200);assert.ok(await cr.locator('.ws-viewport').evaluate(e=>e.scrollLeft)>0);await p.locator('.ws-zoom').selectOption('readable');await p.getByRole('button',{name:'手机视图',exact:true}).tap();await ready();
 await p.getByRole('button',{name:'全屏编辑',exact:true}).tap();assert.ok(await p.evaluate(()=>!!document.fullscreenElement));await ready();await p.getByRole('button',{name:'组件属性',exact:true}).tap();await ins.waitFor();await shot('390-fullscreen-property');await p.keyboard.press('Escape');assert.equal(await ins.isVisible(),false);await p.getByRole('button',{name:'退出全屏编辑',exact:true}).tap();
 await p.reload();await ready();await p.getByRole('button',{name:'列表编排',exact:true}).tap();await p.locator('.pwm-board').waitFor();assert.equal(writes,1);assert.deepEqual(leaks,[]);assert.deepEqual(mutations,[]);
 console.log('PASS true mobile touch: scoped defaults, undo/redo, list movement, page reset preservation, mock save/reload, explicit desktop preview scroll/fullscreen.');
}finally{await touch.unrouteAll({behavior:'ignoreErrors'});await touch.close();await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
