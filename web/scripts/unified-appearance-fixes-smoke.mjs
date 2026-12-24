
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
 const proof=new URL('../../.local/unified-appearance-fixes/',import.meta.url);await mkdir(proof,{recursive:true});
 const allIds=new Set(),nativeIds=new Set();
 for(const meta of PAGE_SCOPE_LIST){
  const available=getAvailableWidgetsForScope(meta.key);
  settings.pageWidgets[meta.key]={left:available.filter((_,i)=>i%2===0).map(w=>({id:w.id,slot:'top'})),right:available.filter((_,i)=>i%2===1).map(w=>({id:w.id,slot:'top'}))};
 }
 // All-widget sweep uses fixture-only config.
 if(process.env.STUDIO_GROUPS_ONLY!=='1'){
 await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);
 await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','home design not ready');
 const full=page.getByRole('button',{name:'全屏编辑',exact:true});
 await full.click();await poll(async()=>await page.evaluate(()=>!!document.fullscreenElement),'fullscreen entry');
 await page.evaluate(()=>window.__studioFullRef=document.fullscreenElement);
 for(const meta of PAGE_SCOPE_LIST){
  await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption(meta.key);
  await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready',meta.key+' renderer not ready');
  assert.equal(await page.evaluate(()=>document.fullscreenElement===window.__studioFullRef),true,meta.key+' changed Fullscreen root');
  const expected=getAvailableWidgetsForScope(meta.key).map(w=>w.id).sort();
  const actual=await canvas.locator('[data-studio-widget]').evaluateAll(els=>els.map(e=>e.dataset.studioWidget).sort());
  assert.deepEqual(actual,expected,meta.key+' canvas missing widget');
  const layer=canvas.locator('iframe[data-studio-widget-layer]');
  await layer.waitFor({state:'visible',timeout:20000});
  await poll(async()=>await canvas.locator('.ws-page-grid').getAttribute('data-studio-layer-ready')==='true',meta.key+' shared layer ready');
  assert.equal(await layer.count(),1);assert.equal(await layer.getAttribute('sandbox'),'allow-scripts');assert.ok(await layer.evaluate(el=>el.hasAttribute('credentialless')));
  const content=canvas.frameLocator('iframe[data-studio-widget-layer]');
  assert.equal(await content.locator('script[src],object,embed').count(),0);
  assert.equal(await content.locator('script').count(),1);
  assert.ok(await content.locator('script').evaluate(el=>{const p=document.querySelector('meta[http-equiv="Content-Security-Policy" i]')?.content||'';return !!el.nonce&&p.includes("'nonce-"+el.nonce+"'")&&/connect-src 'none'/.test(p)&&/form-action 'none'/.test(p)}),'only the nonce-authorized local card-size reporter is allowed');
  for(const id of actual){
   allIds.add(id);
   await widget(id).scrollIntoViewIfNeeded();
   const slot=content.locator('[data-studio-native-slot="'+id+'"]'),rendered=slot.locator('[data-design-widget="'+id+'"]');
   await rendered.waitFor({state:'visible',timeout:15000});
   const dims=await rendered.evaluate(e=>{const slot=e.closest('[data-studio-native-slot]');const a=e.getBoundingClientRect(),b=slot.getBoundingClientRect();return {w:a.width,h:a.height,slotW:b.width,slotH:b.height};});
   assert.ok(dims.w>0&&dims.h>0,id+' has no real geometry');nativeIds.add(id);
   const outer=await widget(id).locator('.wsp-card').boundingBox(),inner=await slot.boundingBox();
   assert.ok(outer&&inner&&Math.abs(outer.x-inner.x)<4&&Math.abs(outer.y-inner.y)<4,meta.key+' '+id+' paint layer out of alignment');
  }
  await page.getByRole('button',{name:'组件库',exact:true}).click();await wait(library);
  await useFilter('全部组件');await sameIds('[data-library-widget]',expected,meta.key+' applicable library membership');
  await library.getByRole('button',{name:'关闭组件库',exact:true}).click();
  if(meta.key==='friends')await page.screenshot({path:fileURLToPath(new URL('friends-all-fullscreen.png',proof))});
 }
 assert.equal(allIds.size,WIDGET_CATALOG.length);assert.equal(nativeIds.size,WIDGET_CATALOG.length);
 console.log('PASS fullscreen across eight scopes and all '+allIds.size+' native SSR applicable widgets');
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');await wait(widget('profile'));
 await widget('profile').click();await wait(inspector);
 await inspector.getByRole('button',{name:'设置：个人资料卡',exact:true}).click();
 const dialog=page.locator('dialog[open]');await wait(dialog);
 assert.equal(await dialog.evaluate(el=>document.fullscreenElement?.contains(el)),true,'widget modal escaped fullscreen root');
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>document.fullscreenElement===window.__studioFullRef),true,'modal close exited fullscreen');
 await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();await inspector.waitFor({state:'hidden'});
 await page.keyboard.press('Escape');await poll(async()=>!(await page.evaluate(()=>document.fullscreenElement)),'Escape did not exit fullscreen');
 assert.equal(await full.isVisible(),true);
 }
 // Reset mock draft to a normal known profile; user database stays untouched.
 settings={theme:{fixedHue:false,hue:121,defaultMode:'light',wallpaperMode:'none'},article:{showLineNumbers:true,lastUpdatedEnable:true},sidebar:{profileCardStyle:'reference'},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'}],right:[{id:'tags',slot:'sticky',collapseAfter:6}]},post:{left:[{id:'profile',slot:'top'}],right:[{id:'toc',slot:'sticky'}]}}};
 await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);
 const groups={palette:'色彩、主题与明暗模式',texture:'页面背景纹理',banner:'顶部横幅与轮播',geometry:'容器宽度、卡片几何与顶栏',sides:'侧栏总开关与单双栏',cardDetails:'边框、标题与悬停交互',feed:'文章列表与封面',families:'标题、正文与代码字体',typeScale:'字号、字重与行高',contents:'文章目录',code:'代码高亮与行号',reading:'阅读增强与文末内容',entry:'文章入场动画'};
 const switchRow=(root,title)=>root.locator('.appearance-switch-row').filter({hasText:title}).getByRole('switch');
 const oldUrl=page.url();
 async function group(key){
   const button=inspector.locator('.ws-setting-group-title').filter({hasText:groups[key]});
   await button.click();assert.equal(await button.getAttribute('aria-expanded'),'true');
   const body=inspector.locator('[data-studio-settings-group="'+key+'"]');await wait(body);
   assert.ok(await body.locator('input,select,button').count()>0,key+' original controls missing');
   assert.equal(page.url(),oldUrl,'complete settings navigated away from canvas');
   return body;
 }
 async function toggle(root,title,to){
   const el=switchRow(root,title);await wait(el);const target=String(to);if(await el.getAttribute('aria-checked')!==target)await el.click();assert.equal(await el.getAttribute('aria-checked'),target);
 }
 await page.getByRole('button',{name:'全局主题',exact:true}).click();await wait(inspector);
 await toggle(await group('palette'),'锁定访客调色板按钮',true);
 for(const key of ['texture','banner','families','typeScale'])await group(key);
 await page.getByRole('button',{name:'页面布局',exact:true}).click();
 for(const key of ['geometry','sides','cardDetails','feed'])await group(key);
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');
 await page.getByRole('button',{name:'编辑文章列表卡片',exact:true}).click();await wait(inspector);
 for(const key of ['feed','cardDetails','geometry','families','typeScale'])await group(key);
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('post');
 await page.getByRole('button',{name:'编辑文章排版',exact:true}).click();await wait(inspector);
 for(const key of ['families','typeScale','contents','entry'])await group(key);
 await toggle(await group('code'),'代码块显示行号',false);
 await toggle(await group('reading'),'启用过时文章提醒条',false);
 assert.equal(writes,0,'full settings draft must not autosave');
 await page.screenshot({path:fileURLToPath(new URL('article-full-settings.png',proof))});
 async function nav(tab){
  const href='/appearance?tab='+tab;const a=page.locator('a[href="'+href+'"]').first();await wait(a);await a.click();
  await poll(()=>page.url().includes('tab='+tab),'legacy tab navigation failed');
 }
 // Old tab must immediately reflect the same unsaved draft.
 await nav('theme');assert.equal(await switchRow(page,'锁定访客调色板按钮').getAttribute('aria-checked'),'true');
 await nav('article');assert.equal(await switchRow(page,'代码块显示行号').getAttribute('aria-checked'),'false');assert.equal(await switchRow(page,'启用过时文章提醒条').getAttribute('aria-checked'),'false');
 assert.equal(writes,0);
 const save=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));
 await page.getByRole('button',{name:'保存配置',exact:true}).click();await save;
 assert.equal(writes,1);assert.equal(settings.theme.fixedHue,true);assert.equal(settings.article.showLineNumbers,false);assert.equal(settings.article.lastUpdatedEnable,false);
 await page.reload();await wait(switchRow(page,'代码块显示行号'));assert.equal(await switchRow(page,'代码块显示行号').getAttribute('aria-checked'),'false');
 await nav('widgets');await wait(canvas);await page.getByRole('button',{name:'全局主题',exact:true}).click();await wait(inspector);assert.equal(await switchRow(await group('palette'),'锁定访客调色板按钮').getAttribute('aria-checked'),'true');
 console.log('PASS all complete settings sections, synced to original tabs before save, no hidden write, explicit one save and reload.');
 // Reset fixture to default friend-specific cards and blocked wallpaper; inspect actual SSR widget markup.
 settings={theme:{wallpaperMode:'banner',defaultMode:'light'},banner:{desktopImages:['https://never-fetch.invalid/blocked.jpg'],mobileImages:['https://never-fetch.invalid/blocked.jpg']},sidebar:{profileCardStyle:'reference',enable:true,arrangement:'dual',side:'left'}};
 await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);
 await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','blocked banner fixture');
 assert.equal(await canvas.locator('.wsp-banner').count(),0,'blocked external wallpaper unnecessarily occupied canvas');
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('friends');
 await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','friends actual renderer not ready');
 const shared=canvas.frameLocator('iframe[data-studio-widget-layer]');const f=id=>shared.locator('[data-studio-native-slot="'+id+'"]');
 await f('friend-site-card').locator('img.fr-my-avatar').waitFor({state:'attached'});
 const avatar=await f('friend-site-card').locator('img.fr-my-avatar').evaluate(e=>({fit:getComputedStyle(e).objectFit,naturalWidth:e.naturalWidth,naturalHeight:e.naturalHeight,src:e.src.startsWith('http://127.0.0.1:13471/')}));
 await poll(async()=>await f('friend-site-card').locator('img.fr-my-avatar').evaluate(e=>e.complete&&e.naturalWidth>0),'actual avatar did not load');
 assert.equal(avatar.fit,'contain');assert.equal(avatar.src,true);
 assert.ok(await f('friend-tags').locator('.fr-tag-cloud .fr-cloud-tag').count()>1,'real tags missing');
 assert.ok(await f('friend-stats').locator('.fr-mini-stats .fr-mini-stat').count()>1,'real overview tiles missing');
 assert.ok(await f('friend-status').locator('.fr-status-form input').count()>0,'real status input missing');
 assert.ok(await f('friend-status').locator('.fr-status-form button').count()>0,'real status action missing');
 for(const id of ['friend-site-card','friend-rules','friend-stats','friend-rss-mini','friend-status','friend-tags']){
   const node=f(id).locator('[data-design-widget="'+id+'"]');await node.waitFor({state:'visible'});
   const layout=await node.evaluate(e=>{const a=e.getBoundingClientRect(),b=e.closest('[data-studio-native-slot]').getBoundingClientRect();return {width:a.width,bottom:a.bottom-b.top,height:b.height};});
   assert.ok(layout.width>0&&layout.bottom<=layout.height+2,id+' card clipped: '+JSON.stringify(layout));
 }
 await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);document.querySelectorAll('.main-content,.content-wrapper').forEach(el=>el.scrollTop=0)});
 await page.screenshot({path:fileURLToPath(new URL('real-friends-1600.png',proof))});
 const v=canvas.locator('.ws-viewport'),b=await widget('friend-status').boundingBox(),vr=await v.boundingBox();
 await v.evaluate((el,y)=>{el.scrollTop+=y},b.y-vr.y-100);await page.waitForTimeout(300);
 await page.screenshot({path:fileURLToPath(new URL('real-friends-right-1600.png',proof))});
 await page.setViewportSize({width:390,height:844});await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);
 await poll(async()=>await canvas.locator('.ws-viewport').getAttribute('data-device')==='mobile','mobile view not active');
 await page.getByRole('button',{name:'组件库',exact:true}).focus();await page.keyboard.press('Enter');await wait(library);
 await page.keyboard.press('Escape');await library.waitFor({state:'hidden'});await poll(async()=>await page.getByRole('button',{name:'组件库',exact:true}).evaluate(el=>document.activeElement===el),'library keyboard focus restoration');
 await page.getByRole('button',{name:'页面布局',exact:true}).focus();await page.keyboard.press('Enter');await wait(inspector);
 const mobile=await inspector.boundingBox();assert.ok(mobile.x>=0&&mobile.x+mobile.width<=391,'mobile inspector overflow');
 await page.keyboard.press('Escape');await inspector.waitFor({state:'hidden'});
 assert.equal(writes,1);
 console.log('PASS native friend card structure, uncropped real avatar, blocked wallpaper no mural, mobile keyboard navigation.');
 assert.equal(writes,1);assert.deepEqual(leaks,[]);assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
