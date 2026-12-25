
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
page.on('dialog',async d=>{try{await d.accept()}catch{}});page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message)});page.on('request',q=>{if(q.url().includes('/proxy/oss/'))console.log('avatar request',q.method())});page.on('response',q=>{if(q.url().includes('/proxy/oss/'))console.log('avatar response',q.status(),q.headers()['content-type'],q.headers()['content-length'])});page.on('requestfailed',q=>{if(q.url().includes('/proxy/oss/'))console.log('avatar failed',q.failure())});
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

const proof=new URL('../../.local/widget-portability/',import.meta.url);
const layer=()=>canvas.frameLocator('iframe[data-studio-widget-layer]');
const choice=v=>inspector.locator('[data-style-kind="profile"][data-style-value="'+v+'"]');
const portable=WIDGET_CATALOG.filter(x=>x.id!=='toc').map(x=>x.id),features=WIDGET_CATALOG.filter(x=>x.category!=='global'&&x.id!=='toc');
const shot=async(name,pg=page)=>{await pg.waitForTimeout(600);await pg.screenshot({path:fileURLToPath(new URL(name+'.png',proof))});};
const ready=async()=>{await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','public snapshot ready',45000);};
const strictNative=process.env.PHASE==='after';
const cross={default:'friend-rules',home:'skill-summary',post:'dash-content',friends:'music-overview',circle:'skill-projects',music:'friend-stats',skills:'circle-stats',dashboard:'friend-rss-mini'};
async function registry(key){await scope(key);await filter('全部组件').click();await search.fill('');const want=key==='post'?[...portable,'toc']:portable;await sameIds('[data-library-widget]',want,key+' full library');assert.equal(await unavailable('toc').count(),key==='post'?0:1);if(key!=='post')assert.match(await unavailable('toc').innerText(),/需要.*文章详情页/);await filter('页面特色').click();const speciality=key==='post'?[...features.map(x=>x.id),'toc']:features.map(x=>x.id);await sameIds('[data-library-widget]',speciality,key+' categories');const m=features.find(x=>x.id===cross[key]);assert.ok(m);await search.fill(m.name);await wait(lib(m.id));assert.match(await lib(m.id).innerText(),/源自/);assert.equal(await lib(m.id).getAttribute('data-library-status'),'available');await library.getByRole('combobox',{name:'添加到栏位'}).selectOption('right');if(key==='friends'){const target=col('right');await lib(m.id).dragTo(target,{sourcePosition:{x:15,y:12},targetPosition:{x:20,y:35}});}else await lib(m.id).click();await poll(async()=>await widget(m.id).count()===1,key+' cross-add actual host');assert.ok((await order('right')).includes(m.id));await showLibrary();await filter('全部组件').click();await search.fill(m.name);await poll(async()=>await lib(m.id).getAttribute('data-library-status')==='added','cross item addition reflected');await search.fill('');await closePanels();}
async function profileStyle(key){await scope(key);await closePanels();await ready();await widget('profile').focus();await widget('profile').press('Enter');await wait(inspector);await choice('reference').waitFor({state:'visible'});for(const style of ['reference','minimal','witchcat','shirone']){await choice(style).click();await poll(async()=>await choice(style).getAttribute('aria-pressed')==='true',key+' actual setting');const sel=style==='shirone'?'.m3-profile:not(.m3-profile--reference):not(.m3-profile--minimal):not(.m3-profile--witchcat)':'.m3-profile--'+style;await poll(async()=>await layer().locator('[data-studio-native-slot=profile] '+sel).count()>0,key+' actual profile style '+style,45000);}await choice('minimal').click();await poll(async()=>await layer().locator('[data-studio-native-slot=profile] .m3-profile--minimal').count()>0,key+' actual minimal',30000);if(['music','skills','dashboard'].includes(key))await shot('after-'+key);}
try{await mkdir(proof,{recursive:true});const pub=(await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json())).appearance_settings;settings=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!==undefined).map(k=>[k,pub[k]]));settings.sidebar={...settings.sidebar,profileCardStyle:'reference'};settings.pageWidgets=Object.fromEntries(PAGE_SCOPE_LIST.map(s=>[s.key,{left:[{id:'profile',slot:'top'}],right:[]}])) ;await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);await page.getByRole('button',{name:'全屏编辑',exact:true}).click();
 assert.equal(portable.length,35);assert.equal(features.length,23);for(const s of PAGE_SCOPE_LIST){await registry(s.key);console.log('registry',s.key,'accepted',cross[s.key]);}
 await scope('home');await showLibrary();await filter('全部组件').click();await search.fill('友链');await shot('after-library-origin');await search.fill('文章目录');assert.equal(await lib('toc').count(),0);assert.equal(await unavailable('toc').count(),1);await search.fill('');await closePanels();
 // Save/reload through actual admin mocked endpoint exactly once; verify new portable entries in every scope.
 assert.equal(writes,0);await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();const saving=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));await page.getByRole('button',{name:'保存配置',exact:true}).click();await saving;assert.equal(writes,1);for(const s of PAGE_SCOPE_LIST)assert.ok(settings.pageWidgets[s.key].right.some(w=>w.id===cross[s.key]),'mock save lost '+s.key);
 await page.reload();await wait(canvas);for(const s of PAGE_SCOPE_LIST){await scope(s.key);await closePanels();assert.equal(await widget(cross[s.key]).count(),1,'reload lost '+s.key);}
 if(strictNative){await page.getByRole('button',{name:'全屏编辑',exact:true}).click();for(const s of PAGE_SCOPE_LIST){await profileStyle(s.key);await poll(async()=>await layer().locator('[data-studio-native-slot="'+cross[s.key]+'"] [data-design-widget="'+cross[s.key]+'"]').count()>0,s.key+' actual foreign native widget',45000);console.log('native profile + foreign widget',s.key);}
 // All 23 former dedicated widgets actually painted outside source route. Mock seed only, independently reload; no API write.
 settings.pageWidgets.home={left:[{id:'profile',slot:'top'},...features.slice(0,12).map(x=>({id:x.id,slot:'top'}))],right:features.slice(12).map(x=>({id:x.id,slot:'top'}))};await page.reload();await wait(canvas);await ready();await poll(async()=>await layer().locator('[data-studio-native-slot] [data-design-widget]').count()>=24,'all cross-origin native cards',60000);const actual=await layer().locator('[data-studio-native-slot] [data-design-widget]').evaluateAll(es=>es.map(e=>({id:e.getAttribute('data-design-widget'),height:e.getBoundingClientRect().height,textLen:e.textContent.trim().length})));for(const item of features){const r=actual.find(x=>x.id===item.id);assert.ok(r&&r.height>10&&r.textLen>0,'foreign native card blank '+item.id);}console.log('all portable specialized native',JSON.stringify(actual));await writeFile(new URL('native-matrix.json',proof),JSON.stringify(actual,null,2));await shot('after-cross-origin-matrix');}
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await mobile.route('**/*',fixtureRoute);const phone=await mobile.newPage();try{await phone.goto(admin+'/appearance?tab=widgets');const pc=phone.locator('.ws-canvas');await pc.waitFor({state:'visible'});await phone.getByRole('combobox',{name:'页面组件作用域'}).selectOption('friends');await phone.getByRole('button',{name:'组件库',exact:true}).tap();const pl=phone.locator('.ws-library');await pl.waitFor({state:'visible'});await pl.getByRole('button',{name:'页面特色',exact:true}).tap();await pl.getByRole('searchbox',{name:'搜索可用组件'}).fill('技能统计');const card=pl.locator('[data-library-widget="skill-summary"]');await card.waitFor({state:'visible'});assert.match(await card.innerText(),/源自/);await shot('after-mobile-library',phone);await card.tap();await pc.locator('[data-studio-widget="skill-summary"]').waitFor({state:'attached'});assert.equal(await pc.locator('[data-studio-widget="skill-summary"]').count(),1);if(strictNative)await poll(async()=>await phone.frameLocator('iframe[data-studio-widget-layer]').locator('[data-design-widget="skill-summary"]').count()>0,'mobile foreign native',45000);}finally{await mobile.unrouteAll({behavior:'ignoreErrors'});await mobile.close();}assert.deepEqual(mutations,[]);assert.deepEqual(leaks,[]);assert.equal(writes,1);console.log('PASS portability registry all8, mock save/reload, origin filters/TOC, mobile',strictNative?'and native matrix':'registry only');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}