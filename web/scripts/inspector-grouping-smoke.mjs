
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


const proof=new URL('../../.local/inspector-grouping/',import.meta.url);await mkdir(proof,{recursive:true});
const pub=(await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json())).appearance_settings;
settings=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!==undefined).map(k=>[k,pub[k]]));
settings.theme={...settings.theme,wallpaperMode:'banner',textureEnable:true};settings.banner={...settings.banner,desktopImages:['/images/design-preview-cover.svg'],mobileImages:['/images/design-preview-cover.svg']}; const original=structuredClone(settings);
const results={};const initial=Number(settings.theme.hue),initialFont=Number(settings.fonts.baseFontSize),newHue=initial===210?180:210,newSize=initialFont===18?17:18;
function controls(p){const inspector=p.locator('.ws-inspector');return {inspector,studio:p.locator('.ws-studio'),group:name=>inspector.getByRole('button',{name,exact:true}),field:name=>inspector.getByLabel(name,{exact:true}),rows:()=>inspector.locator('.ws-default-row'),openBody:()=>inspector.locator('[data-studio-settings-group]:visible')};}
const measureInspector=async ins=>ins.evaluate(e=>{const r=e.getBoundingClientRect(),is=el=>el.checkVisibility()&&el.getBoundingClientRect().width>0;const ctr=[...e.querySelectorAll('input,select,button,textarea')].filter(is);return {width:r.width,clientH:e.clientHeight,scrollH:e.scrollHeight,scrollW:e.scrollWidth,visibleControls:ctr.filter(f=>{const x=f.getBoundingClientRect();return x.top>=r.top&&x.bottom<=r.bottom}).length,totalControls:ctr.length,defaultRows:e.querySelectorAll('.ws-default-row').length,groups:[...e.querySelectorAll('.ws-setting-group-title')].map(el=>({name:el.textContent.trim(),open:el.getAttribute('aria-expanded'),top:el.getBoundingClientRect().top-r.top,height:el.getBoundingClientRect().height})),scrollTop:e.scrollTop};});
async function onlyOpen(c,name){assert.equal(await c.group(name).getAttribute('aria-expanded'),'true');const exp=await c.inspector.locator('.ws-setting-group-title[aria-expanded=true]').count();assert.equal(exp,1,'accordion should have exactly one open group');}
async function choose(c,name){await c.group(name).click();await onlyOpen(c,name);}
async function touchable(el,label){await el.scrollIntoViewIfNeeded();const r=await el.boundingBox();assert.ok(r&&r.height>=43,label+' touch target below 44px: '+JSON.stringify(r));}
async function defaults(c){const rows=await c.rows().evaluateAll(es=>es.map(e=>({label:e.dataset.defaultField,default:e.dataset.atDefault,dirty:e.dataset.savedDirty,text:e.textContent.trim(),button:e.querySelector('button')?.getAttribute('aria-label'),hasDisabled:e.querySelector('button')?.disabled})));for(const r of rows){assert.ok(r.label&&r.text.includes('默认'),JSON.stringify(r));if(r.default==='true')assert.ok(!r.button,'same-as-factory field still displays disabled reset '+r.label);if(r.default==='false')assert.ok(r.button&&!r.hasDisabled,'changed field lacks enabled reset');}return rows;}
try{
 const p=page,c=controls(p);await p.setViewportSize({width:1733,height:1080});await p.goto(admin+'/appearance?tab=widgets');await c.studio.waitFor();await poll(async()=>await c.studio.getAttribute('data-public-preview-status')==='ready','real SSR');await c.studio.evaluate(e=>e.style.setProperty('--ws-dock','374px'));
 await p.getByRole('button',{name:'全局主题',exact:true}).click();await c.inspector.waitFor();
 await onlyOpen(c,'色彩与明暗');results.desktop374=await measureInspector(c.inspector);console.log('desktop compact',JSON.stringify(results.desktop374));await p.screenshot({path:fileURLToPath(new URL('after-desktop374-top.png',proof))});
 if(process.env.INSPECTOR_GEOMETRY_DEFER!=='1')assert.ok(results.desktop374.scrollH<1823*.7,'desktop accordion remains excessively long');assert.ok(results.desktop374.groups.length>=4);
 const history=p.locator('.appearance-page');const depth=async()=>Number(await history.getAttribute('data-undo-depth'));const start=await depth();
 const hue=c.openBody().locator('.appearance-hue-slider');await hue.fill(String(newHue));await poll(async()=>await hue.inputValue()===String(newHue),'hue change');assert.equal(await depth(),start+1);
 let dr=c.inspector.locator('[data-default-field="主题色相"]');assert.equal(await dr.getAttribute('data-saved-dirty'),'true');await defaults(c);
 const hname='字体';await c.group(hname).focus();await p.keyboard.press('Enter');await onlyOpen(c,hname);assert.equal(await depth(),start+1,'accordion state added history');const fonts=c.field('全站桌面基准字号');await fonts.fill(String(newSize));await poll(async()=>await fonts.inputValue()===String(newSize),'font change');assert.equal(await depth(),start+2);results.fontDefaults=await defaults(c);results.fontOpenDesktop=await measureInspector(c.inspector);assert.ok(results.fontOpenDesktop.scrollH<1800,'font library still overlong');assert.equal(await c.openBody().locator('[data-selected-font-sample]').count(),4);results.fontSamples=await c.openBody().locator('[data-selected-font-sample]').evaluateAll(es=>es.map(e=>({role:e.dataset.selectedFontSample,text:e.textContent.trim(),font:getComputedStyle(e).fontFamily})));assert.ok(results.fontSamples.every(x=>x.text&&x.font));await p.screenshot({path:fileURLToPath(new URL('after-desktop374-fonts.png',proof))});
 await c.inspector.getByRole('button',{name:'关闭属性'}).click();await p.getByRole('button',{name:'全局主题',exact:true}).click();await onlyOpen(c,hname);assert.equal(await fonts.inputValue(),String(newSize),'group reopening lost draft font');
 await p.getByRole('button',{name:'撤销',exact:true}).click();await poll(async()=>await fonts.inputValue()===String(initialFont),'undo font');await p.getByRole('button',{name:'重做',exact:true}).click();await poll(async()=>await fonts.inputValue()===String(newSize),'redo font');
 await choose(c,'壁纸');const mode=c.openBody().locator('select').filter({has:p.locator('option[value=overlay]')});const checkMode=async value=>{await mode.selectOption(value);await poll(async()=>await mode.inputValue()===value,'mode '+value);results['wallpaper-'+value]={...await measureInspector(c.inspector),fields:await c.openBody().locator('input,select').evaluateAll(es=>es.map(e=>({label:e.getAttribute('aria-label')||e.labels?.[0]?.textContent.trim(),type:e.type}))),defaults:await defaults(c)};console.log('MODE',value,JSON.stringify(results['wallpaper-'+value].fields));};
  await checkMode('none');assert.equal(await c.openBody().locator('input,select').count(),1,'none must not show image fields');
 await checkMode('banner');assert.ok(await c.openBody().getByLabel('裁切焦点 (object-position)',{exact:true}).count()===1);
 assert.equal(await c.openBody().getByLabel('壁纸透明度',{exact:true}).count(),0);
 await checkMode('fullscreen');const fullLayout=c.openBody().getByLabel('全屏布局',{exact:true});await fullLayout.selectOption('classic');
 assert.equal(await c.openBody().getByLabel('裁切焦点 (object-position)',{exact:true}).count(),0);
 assert.equal(await c.openBody().getByLabel('背景模糊度',{exact:true}).count(),0);
 await fullLayout.selectOption('hero');assert.equal(await c.openBody().getByLabel('背景模糊度',{exact:true}).count(),1);assert.equal(await c.openBody().getByLabel('卡片透明度',{exact:true}).count(),1);assert.ok((await c.openBody().innerText()).includes('滚动时壁纸渐进模糊'));assert.equal(await c.openBody().getByLabel('壁纸透明度',{exact:true}).count(),0);results.heroDefaults=await defaults(c);
 await checkMode('overlay');assert.equal(await c.openBody().getByLabel('壁纸透明度',{exact:true}).count(),1);assert.equal(await c.openBody().getByLabel('背景模糊度',{exact:true}).count(),1);assert.equal(await c.openBody().getByLabel('卡片透明度',{exact:true}).count(),1);assert.equal(await c.openBody().getByLabel('裁切焦点 (object-position)',{exact:true}).count(),0);assert.equal(await c.openBody().getByLabel('首页 Banner 主标题（留空则自动使用网站名称）',{exact:true}).count(),0);
 await p.screenshot({path:fileURLToPath(new URL('after-desktop374-wallpaper.png',proof))});
 await choose(c,'纹理');results.textureDefaults=await defaults(c);console.log('texture defaults',results.textureDefaults.map(x=>x.label));
 await choose(c,'色彩与明暗');assert.equal(await hue.inputValue(),String(newHue),'group lost theme draft');
 await c.inspector.getByRole('button',{name:'关闭属性'}).click();await p.getByRole('button',{name:'组件属性',exact:true}).click();await c.inspector.waitFor();const widgetGroups=await c.inspector.locator('.ws-setting-group-title').allTextContents();results.widgetGroups=widgetGroups;assert.ok(widgetGroups.some(x=>x.includes('本页位置')));assert.ok(widgetGroups.some(x=>x.includes('组件设置')));assert.equal(await c.inspector.locator('.ws-setting-group-title').count(),2);
 await onlyOpen(c,'组件设置');await choose(c,'本页位置');assert.equal(await c.inspector.getByLabel('停靠方式',{exact:true}).count(),1);
 await c.inspector.getByRole('button',{name:'关闭属性'}).click();await p.getByRole('button',{name:'全局主题',exact:true}).click();await onlyOpen(c,'色彩与明暗');assert.equal(await hue.inputValue(),String(newHue),'context switch lost draft');
 assert.equal(writes,0);const save=p.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));await p.getByRole('button',{name:'保存配置',exact:true}).click();await save;assert.equal(writes,1);assert.equal(settings.theme.hue,newHue);assert.equal(settings.fonts.baseFontSize,newSize);assert.equal(settings.theme.wallpaperMode,'overlay');
 await p.reload();await c.studio.waitFor();await p.getByRole('button',{name:'全局主题',exact:true}).click();await onlyOpen(c,'色彩与明暗');assert.equal(await hue.inputValue(),String(newHue));await choose(c,'字体');assert.equal(await fonts.inputValue(),String(newSize));
 // New true touch context: independent panel sizing/group controls, real public SSR.
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});await ctx.route('**/*',fixtureRoute);const mpage=await ctx.newPage(),mc=controls(mpage);
 await mpage.goto(admin+'/appearance?tab=widgets');await mc.studio.waitFor();await poll(async()=>await mc.studio.getAttribute('data-public-preview-status')==='ready','mobile real SSR');await mpage.getByRole('button',{name:'全局主题',exact:true}).tap();await mc.inspector.waitFor();await onlyOpen(mc,'色彩与明暗');results.mobile390=await measureInspector(mc.inspector);console.log('mobile compact',JSON.stringify(results.mobile390));
 if(process.env.INSPECTOR_GEOMETRY_DEFER!=='1')assert.ok(results.mobile390.scrollH<2110*.5,'mobile accordion remains long');const fg=results.mobile390.groups.find(g=>g.name.includes('字体'));if(process.env.INSPECTOR_GEOMETRY_DEFER!=='1')assert.ok(fg&&fg.top+fg.height<=results.mobile390.clientH+1,'font group not on initial phone screen');
 await touchable(mc.group('字体'),'font header');await mpage.screenshot({path:fileURLToPath(new URL('after-mobile390-top.png',proof))});await mc.group('字体').tap();await onlyOpen(mc,'字体');results.fontOpenMobile=await measureInspector(mc.inspector);assert.ok(results.fontOpenMobile.scrollH<1800,'phone font list overlong');assert.equal(await mc.openBody().locator('[data-selected-font-sample]').count(),4);await touchable(mc.field('独立标题字体'),'heading font select');const mfont=mc.field('全站桌面基准字号');await mfont.fill('17');const mr=mc.inspector.locator('[data-default-field="全站桌面基准字号"]');await mr.waitFor();assert.equal(await mr.locator('button').count(),1);await touchable(mr.locator('button'),'reset');await mpage.screenshot({path:fileURLToPath(new URL('after-mobile390-font.png',proof))});
 await mc.group('壁纸').tap();await onlyOpen(mc,'壁纸');await touchable(mc.openBody().locator('select').filter({has:mpage.locator('option[value=overlay]')}),'wallpaper mode select');await mpage.screenshot({path:fileURLToPath(new URL('after-mobile390-wallpaper.png',proof))});
 await mpage.keyboard.press('Escape');assert.equal(await mc.inspector.isVisible(),false);await ctx.unrouteAll({behavior:'ignoreErrors'});await ctx.close();assert.equal(writes,1);assert.deepEqual(mutations,[]);assert.deepEqual(leaks,[]);await writeFile(new URL('after-metrics.json',proof),JSON.stringify(results,null,2));console.log('PASS grouped theme, widget, state, defaults, actual save/reload and touch');
}catch(e){await writeFile(new URL('after-partial.json',proof),JSON.stringify(results,null,2));throw e;}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
