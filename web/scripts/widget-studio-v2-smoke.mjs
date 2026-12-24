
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
async function openSettingGroup(name){const g=inspector.getByRole('button',{name,exact:true});if(await g.getAttribute('aria-expanded')!=='true')await g.click();}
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
   return {device:v.dataset.device,zoom:getComputedStyle(e).zoom,logicalWidth:Number(e.dataset.logicalWidth),windowWidth:e.parentElement.getBoundingClientRect().width,width:e.getBoundingClientRect().width,viewport:v.clientWidth,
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
 assert.ok(m.logicalWidth>0&&Number(m.zoom)>0,label+' fit-width needs valid scale');assert.ok(Math.abs(m.width-m.logicalWidth*Number(m.zoom))<=3,label+' logical width should be independent of the panel area');
 assert.ok(m.windowWidth<=m.viewport+3,label+' visible content window overflows its viewport');
 assert.equal(m.wholeRaster,0,label+' still uses whole-page/card JPEGs');
 assert.ok(m.nativeText>8,label+' content lacks native text');
}
try{
 await mkdir(out,{recursive:true});
 await page.goto(admin+'/appearance?tab=widgets');
 await wait(canvas);assert.equal(await library.isVisible(),false);assert.equal(await inspector.isVisible(),false);
 await libraryToggle.focus();await page.keyboard.press('Enter');await wait(library);assert.equal(await libraryToggle.getAttribute('aria-expanded'),'true');
 await page.keyboard.press('Escape');assert.equal(await library.isVisible(),false);assert.equal(await libraryToggle.evaluate(el=>document.activeElement===el),true);
 await widget('profile').focus();await page.keyboard.press('Enter');await wait(inspector);assert.equal(await inspectorToggle.getAttribute('aria-expanded'),'true');
 await page.keyboard.press('Escape');assert.equal(await inspector.isVisible(),false);await poll(async()=>await widget('profile').evaluate(el=>document.activeElement===el),'widget keyboard focus not restored');
 await showLibrary();
 assert.equal(await filter('全部组件').getAttribute('aria-pressed'),'true');
 if(process.env.STUDIO_INTERACTIONS_ONLY!=='1')for(const meta of PAGE_SCOPE_LIST){
   await scope(meta.key);
   if(process.env.STUDIO_CATALOG_ONLY!=='1'){
     await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready',meta.key+' real public page unavailable');
     assert.equal(await canvas.locator('.wsp-page-content').getAttribute('data-preview-status'),'ready');
   }
   await useFilter('全部组件');
   const eligible=getAvailableWidgetsForScope(meta.key);
   const allowed=eligible.map(w=>w.id),other=WIDGET_CATALOG.filter(w=>!allowed.includes(w.id));
   await sameIds('[data-library-widget]',allowed,meta.key+' 全部可用');
   const added=selectedIds(meta.key);
   await useFilter('已添加');
   await sameIds('[data-library-widget]',added,meta.key+' 已添加');
   await useFilter('通用组件');
   await sameIds('[data-library-widget]',eligible.filter(w=>w.category==='global').map(w=>w.id),meta.key+' 通用');
   await useFilter('页面特色');
   await sameIds('[data-library-widget]',eligible.filter(w=>w.category!=='global').map(w=>w.id),meta.key+' 专属');
   await useFilter('全部组件');
   if(other.length){
     const tail=library.getByText(/需要页面上下文/).first();
     if(await tail.isVisible()&&!(await unavailable(other[0].id).isVisible()))await tail.click();
     await sameIds('[data-unavailable-widget]',other.map(w=>w.id),meta.key+' 本页不可用');
     for(const item of other){
       const el=unavailable(item.id);
       assert.ok(await el.evaluate(e=>e.hasAttribute('disabled')||e.getAttribute('aria-disabled')==='true'||(!e.matches('button,a,input,[tabindex],[role=button]')&&!e.querySelector('button,a,input,[tabindex],[role=button]'))),'unavailable item actionable '+item.id);
     }
   }
   await search.fill(''); // Scope changes should not end up hiding unrelated eligible items.
 }
 if(process.env.STUDIO_INTERACTIONS_ONLY!=='1')console.log('PASS all 8 page scopes: exact eligible catalog, category filters, added states, origin labels and only genuinely context-bound entries non-addable');

 await scope('home');await useFilter('全部组件');
 const other= WIDGET_CATALOG.find(w=>w.id==='friend-site-card');
 await search.fill(other.name);
 await wait(lib(other.id));
 assert.equal(await unavailable(other.id).count(),0);
 assert.match(await lib(other.id).textContent(),/源自友人账/);
 assert.equal(await writes,0);
 await search.fill('quote');
 await sameIds('[data-library-widget]',['quote'],'search by widget ID');
 await search.fill('');
 if(process.env.STUDIO_CATALOG_ONLY==='1'){await browser.close();process.exit(0);}
 await closePanels();
 await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','real public renderer did not load');
 assert.ok(realPublicTitles.length>0,'real public homepage response must contain articles');
 const shown=await canvas.frameLocator('.wsp-live-center').locator('.m3-blog-postcard__title').evaluateAll(els=>els.map(e=>e.textContent.replace(/\s+/g,' ').trim().slice(0,200)));
 assert.ok(shown.length>0&&shown.every(t=>realPublicTitles.includes(t)),'native preview titles do not match real public data');
 const brandText=await canvas.locator('.wsp-brand-name').textContent();
 assert.ok(realPublicName&&brandText.trim()===realPublicName,'native brand does not match actual public site');
 await assertNative('desktop');
 await canvas.screenshot({path:fileURLToPath(new URL('after-desktop.png',out))});
 await page.locator('.ws-studio').screenshot({path:fileURLToPath(new URL('workspace-final.png',out))});
 for(const device of ['平板','手机','桌面']){
   await page.getByRole('button',{name:device+'视图',exact:true}).click();
   await assertNative('device-'+device);
   await canvas.screenshot({path:fileURLToPath(new URL('after-'+device+'.png',out))});
 }
 const zoom=page.getByLabel('画布缩放',{exact:true});
 assert.equal(await zoom.inputValue(),'readable');
 await zoom.selectOption('0.65');
 assert.ok(Math.abs(Number((await nativeMetrics()).zoom)-.65)<.01);
 await zoom.selectOption('readable');
 await assertNative('readable-restored');
 const full=page.getByRole('button',{name:'全屏编辑',exact:true});
 if(await full.isVisible()){
   await full.click();await poll(async()=>await page.evaluate(()=>!!document.fullscreenElement),'fullscreen editor did not enter');
   await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();
   await poll(async()=>await page.evaluate(()=>!document.fullscreenElement),'fullscreen editor did not exit');
 }

 // Add/move/reorder using the library and direct canvas, then explicit isolated save.
 await showLibrary();await lib('quote').click();await closePanels();
 await wait(widget('quote'));
 assert.ok((await order('left')).includes('quote'));
 await widget('quote').scrollIntoViewIfNeeded();
 const dragTarget=widget('announcement');
 await dragTarget.scrollIntoViewIfNeeded();
 await widget('quote').dragTo(dragTarget,{sourcePosition:{x:10,y:10},targetPosition:{x:10,y:8}});
 assert.ok((await order('left')).indexOf('quote')<(await order('left')).indexOf('announcement'),'visible adjacent drag must reorder');
 // Both first-card drag handles are visible simultaneously. Native HTML5 drag
 // between distant vertical positions requires user edge-scroll, not dragTo auto teleport.
 const view=canvas.locator('.ws-viewport');await view.evaluate(e=>{e.scrollTop=0;e.scrollLeft=0});
 const dragSource=widget('profile'),dragOther=widget('tags');
 const [vr,sr,tr]=await Promise.all([view.boundingBox(),dragSource.boundingBox(),dragOther.boundingBox()]);
 assert.ok([sr,tr].every(b=>b&&b.y+10>=vr.y&&b.y+10<=vr.y+vr.height),'cross-column handles are not simultaneously visible');
 await dragSource.dragTo(dragOther,{sourcePosition:{x:10,y:10},targetPosition:{x:10,y:8}});
 assert.ok((await order('right')).includes('profile'),'same-screen cross-column drag failed');
 await selectWidget('profile');
 await openSettingGroup('本页位置');await inspector.getByRole('button',{name:'移到左栏',exact:true}).click();
 assert.ok((await order('left')).includes('profile'));
 // Right column now stretches with the grid. Align the lower profile handle into
 // view and choose an actual DOM hit-test point in the empty right-column region.
 const blankSource=widget('profile');
 await closePanels();await blankSource.scrollIntoViewIfNeeded();
 await view.evaluate((e)=>{const src=e.querySelector('[data-studio-widget="profile"]');if(src)e.scrollTop+=src.getBoundingClientRect().top-e.getBoundingClientRect().top-60});
 const [vv,sourceBox,rightBox]=await Promise.all([view.boundingBox(),blankSource.boundingBox(),col('right').boundingBox()]);
 const sx=sourceBox.x+16,sy=sourceBox.y+12,dx=rightBox.x+rightBox.width/2;
 assert.ok(sy>=vv.y+3&&sy<=vv.y+vv.height-3,'blank drag source not in view');
 const dy=await page.evaluate(({x,top,bottom,preferred})=>{
   const points=[];for(let y=top;y<=bottom;y+=7){
     const hit=document.elementFromPoint(x,y);
     if(hit?.closest('[data-studio-column]')?.getAttribute('data-studio-column')==='right'&&!hit.closest('[data-studio-widget],button'))points.push(y);
   }
   return points.sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred))[0]??null;
 },{x:dx,top:Math.max(vv.y+42,rightBox.y+5),bottom:Math.min(vv.y+vv.height-42,rightBox.y+rightBox.height-5),preferred:sy});
 assert.notEqual(dy,null,'no visible blank right-column drop point found');
 await page.mouse.move(sx,sy);await page.mouse.down();
 await page.mouse.move(sx+6,sy+4,{steps:4});
 await page.mouse.move(dx,dy,{steps:12});await page.mouse.move(dx+1,dy,{steps:2});await page.mouse.up();
 assert.ok((await order('right')).includes('profile'),'blank right-column drag failed');
 await selectWidget('profile');
 await openSettingGroup('本页位置');await inspector.getByRole('button',{name:'移到左栏',exact:true}).click();
 await selectWidget('quote');
 await openSettingGroup('本页位置');await inspector.getByRole('button',{name:'移到右栏',exact:true}).click();
 assert.ok((await order('right')).includes('quote'));
 // Drag a top card down to the scroll viewport's lower edge and hold.
 // The viewport must advance without wheel input and stop immediately after dragend.
 await closePanels();await view.evaluate(e=>{e.scrollTop=0;e.scrollLeft=0});
 const topId=(await order('left'))[0],topCard=widget(topId);
 const [vb,tb]=await Promise.all([view.boundingBox(),topCard.boundingBox()]);
 const scBefore=await view.evaluate(e=>e.scrollTop);
 await page.mouse.move(tb.x+14,tb.y+12);await page.mouse.down();
 await page.mouse.move(tb.x+20,tb.y+16,{steps:4});
 await page.mouse.move(vb.x+vb.width/2,vb.y+vb.height-6,{steps:14});
 await poll(async()=>await view.evaluate(e=>e.scrollTop)>scBefore+30,'holding a drag at viewport edge did not autoscroll');
 await page.mouse.up();
 await page.waitForTimeout(100);
 const stopped=await view.evaluate(e=>e.scrollTop);
 await page.waitForTimeout(400);
 assert.ok(Math.abs(await view.evaluate(e=>e.scrollTop)-stopped)<2,'scroll continues after dragend');
 await showLibrary();assert.equal(await lib('quote').getAttribute('data-library-status'),'added');
 assert.match(await lib('quote').innerText(),/已在右栏/);
 await selectWidget('profile');
 await openSettingGroup('组件设置');await inspector.getByRole('button',{name:'设置：个人资料卡',exact:true}).click();
 const d=page.locator('dialog[open]');
 await d.getByRole('button',{name:/极简横向卡/}).click();
 await d.getByRole('button',{name:'应用',exact:true}).click();
 assert.equal(await widget('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'minimal');
 assert.equal(writes,0);
 const save=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));
 await page.getByRole('button',{name:'保存配置',exact:true}).click();
 await save;
 assert.equal(writes,1);
 assert.ok(settings.pageWidgets.home.right.some(w=>w.id==='quote'));
 assert.equal(settings.sidebar.profileCardStyle,'minimal');
 await page.reload();
 await wait(widget('quote'));
 assert.equal(await widget('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'minimal');

 // Mobile actual admin screen (not just device simulation).
 const collapse=page.getByTitle('收起侧边栏',{exact:true});if(await collapse.isVisible())await collapse.click();
 await page.setViewportSize({width:390,height:844});
 await closePanels();
 await assertNative('mobile-screen');
 assert.equal(await canvas.locator('.ws-viewport').getAttribute('data-device'),'mobile');
 await poll(async()=>{const b=await canvas.boundingBox();return b&&b.width>=350;},'mobile canvas did not expand to available screen width');
 const mobileWidth=await canvas.boundingBox();
 await showLibrary();
 assert.equal(await canvas.locator('.ws-viewport').getAttribute('data-device'),'mobile');
 await page.waitForTimeout(200);
 const overlayWidth=await canvas.boundingBox();
 assert.equal(await library.evaluate(el=>getComputedStyle(el).position),'absolute');
 assert.ok(Math.abs(overlayWidth.width-mobileWidth.width)<12,'mobile panel must overlay canvas: '+JSON.stringify({before:mobileWidth.width,after:overlayWidth.width})); await wait(library);
 await useFilter('已添加');
 assert.ok((await ids('[data-library-widget]')).includes('quote'));
 const box=await library.boundingBox();
 assert.ok(box&&box.x>=0&&box.x+box.width<=391,'mobile library overflows');
 await page.screenshot({path:fileURLToPath(new URL('after-mobile-library.png',out))});
 // Fail closed explicitly: unavailable source cannot masquerade as the old demo JPEG page.
 forceUnavailable=true;
 await page.setViewportSize({width:1600,height:1000});
 await page.reload();
 await wait(canvas);
 await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='unavailable','503 fallback state not shown');
 assert.equal(await canvas.locator('.wsp-page-content').getAttribute('data-preview-status'),'unavailable');
 assert.equal(await canvas.locator('.wsp-live-center,.wsp-post-title').count(),0,'unavailable preview must not invent article titles');
 await assertNative('unavailable');
 await showLibrary();await lib('weather').click();
 await wait(widget('weather'));
 assert.equal(writes,1,'fallback add must remain draft only');
 assert.ok(publicReads>0);
 assert.deepEqual(mutations,[]);
 assert.deepEqual(leaks,[]);
 assert.deepEqual(errors,[]);
 await writeFile(new URL('after-metrics.json',out),JSON.stringify(metrics,null,2));
 console.log('PASS widget studio catalog and native readable canvas, device views, drag/drop, explicit mocked save/reload and actual mobile. No real writes or credentials.');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
