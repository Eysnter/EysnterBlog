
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

const proof=new URL('../../.local/calendar-parity/',import.meta.url);const phase=process.env.PHASE||'before';
const layer=()=>canvas.frameLocator('iframe[data-studio-widget-layer]');
function calendarMetrics(e){const root=e.closest('widget-layout')||e.querySelector('widget-layout')||e;const q=(selector)=>{const a=root.matches(selector)?root:root.querySelector(selector);if(!a)return null;const c=getComputedStyle(a),r=a.getBoundingClientRect();return {class:a.className,x:r.x,y:r.y,w:r.width,h:r.height,font:c.fontFamily,size:c.fontSize,color:c.color,bg:c.backgroundColor,border:c.borderRadius,display:c.display,gap:c.gap,grid:c.gridTemplateColumns,padding:c.padding,opacity:c.opacity};};const card=q('.m3-card'),grid=q('.m3-calendar__grid'),panel=q('.m3-calendar__panel');const controls=[...root.querySelectorAll('.m3-calendar__bar button')].map(b=>({label:b.getAttribute('aria-label'),disabled:b.disabled,opacity:getComputedStyle(b).opacity,color:getComputedStyle(b).color,icon:b.querySelectorAll('svg').length,rect:b.getBoundingClientRect().toJSON()}));return {card,cardGap:card&&grid?card.y+card.h-grid.y-grid.h:null,panel,panelStyle:root.querySelector('.m3-calendar__panel')?.getAttribute('style'),heading:q('.widget-layout__header'),controls,root:q('#calendar')||q('[data-design-widget=calendar]')||q('.m3-calendar'),calendar:q('.m3-calendar'),title:q('.m3-calendar__title'),bar:q('.m3-calendar__bar'),week:q('.m3-calendar__weekdays'),day:q('.m3-calendar__day'),grid:q('.m3-calendar__grid'),today:q('.m3-calendar__day--today'),hasPost:q('.m3-calendar__day--has-posts'),days:e.querySelectorAll('.m3-calendar__day').length,blanks:e.querySelectorAll('.m3-calendar__blank').length,weekdays:e.querySelectorAll('.m3-calendar__weekday').length,markedDays:[...root.querySelectorAll('.m3-calendar__day--has-posts')].map(x=>Number(x.textContent.trim())),todayDay:Number(root.querySelector('.m3-calendar__day--today')?.textContent.trim()),hasPostCount:e.querySelectorAll('.m3-calendar__day--has-posts').length,html:e.outerHTML.slice(0,450)};}
try{await mkdir(proof,{recursive:true});const pub=(await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json())).appearance_settings;settings=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!==undefined).map(k=>[k,pub[k]]));settings.pageWidgets={...settings.pageWidgets,home:{left:[{id:'calendar',slot:'top'}],right:[]}};const visitor=await browser.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:1});const guest=await visitor.newPage();await visitor.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());if(u.origin!==front||!['GET','HEAD'].includes(q.method())||q.resourceType()==='media')return r.abort();if(u.pathname==='/'||/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles|widget-data)\//.test(u.pathname))return r.continue();return r.abort()});let live=null;try{await guest.goto(front+'/',{waitUntil:'domcontentloaded'});const c=guest.locator('#calendar:visible').first();if(await c.count()){await c.scrollIntoViewIfNeeded();await c.locator('.m3-calendar').waitFor({state:'visible'});await guest.waitForTimeout(1300);live=await c.evaluate(calendarMetrics);await c.screenshot({path:fileURLToPath(new URL(phase+'-public-calendar.png',proof))});await c.locator('xpath=ancestor::widget-layout[1]').screenshot({path:fileURLToPath(new URL(phase+'-public-card.png',proof))});console.log('public calendar',JSON.stringify(live));}else console.log('public home currently no calendar');}finally{await visitor.unrouteAll({behavior:'ignoreErrors'});await visitor.close();}if(phase==='after'&&live?.card)settings.layout={...settings.layout,sidebarWidth:live.card.w/(settings.fonts?.baseFontSize||16)};settings.pageWidgets.music={left:[{id:'calendar',slot:'top'}],right:[]};await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','actual design renderer ready',45000);const host=widget('calendar');await wait(host);await host.focus();await host.press('Enter');await poll(async()=>await layer().locator('[data-studio-native-slot=calendar]').count()>0,'native calendar slot',40000);await page.waitForTimeout(700);const card=layer().locator('[data-studio-native-slot=calendar]');const design=await card.evaluate(calendarMetrics);const grip=await host.locator('.ws-card-grip').boundingBox(),heading=await card.locator('.widget-layout__header span').last().boundingBox();const overlap=Math.max(0,Math.min(grip.x+grip.width,heading.x+heading.width)-Math.max(grip.x,heading.x))*Math.max(0,Math.min(grip.y+grip.height,heading.y+heading.height)-Math.max(grip.y,heading.y));design.grip=grip;design.headingText=heading;design.badgeOverlap=overlap;console.log('design calendar',JSON.stringify(design));if(phase==='after'){assert.ok(design.panel.h<=.5,'empty panel added height');assert.ok(Math.abs(design.card.w-live.card.w)<2,'controlled exact card width mismatch');assert.ok(Math.abs(design.cardGap-live.cardGap)<2,'card bottom gap mismatch');assert.ok(design.controls[0].icon===1&&design.controls[2].icon===1,'calendar arrows missing');assert.equal(design.controls[0].disabled,false);assert.equal(design.controls[2].disabled,true);assert.equal(design.controls[0].opacity,'1');assert.equal(design.controls[2].opacity,'0.38');assert.ok(!design.today.class.includes('has-posts'),'today falsely has sample post');assert.equal(design.today.opacity,'0.55');assert.ok(design.markedDays.every(day=>day<design.todayDay),'example marks nonhistorical dates');assert.equal(design.badgeOverlap,0,'canvas badge covers actual calendar title');assert.equal(design.weekdays,live.weekdays);assert.equal(design.days,live.days);}await page.screenshot({path:fileURLToPath(new URL(phase+'-admin-calendar.png',proof))});await card.screenshot({path:fileURLToPath(new URL(phase+'-native-calendar.png',proof))});console.log('host',await host.evaluate(e=>({rect:e.getBoundingClientRect().toJSON(),render:e.querySelector('[data-preview-render]')?.getAttribute('data-preview-render'),scale:getComputedStyle(e).zoom})));const extra={};if(phase==='after'){
 // Unselected selected title remains completely native; no artwork replacement.
 if(await inspector.isVisible())await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();await page.mouse.move(1500,40);await page.waitForTimeout(450);await page.screenshot({path:fileURLToPath(new URL('after-unselected-calendar.png',proof))});
 settings.theme={...settings.theme,defaultMode:'dark'};await page.reload();await wait(canvas);await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await poll(async()=>await canvas.locator('.ws-paper').getAttribute('data-design-theme')==='dark','actual mocked dark theme');await poll(async()=>await layer().locator('[data-studio-native-slot=calendar] .m3-calendar').count()>0,'dark native calendar',30000);await page.waitForTimeout(450);extra.dark=await layer().locator('[data-studio-native-slot=calendar]').evaluate(calendarMetrics);assert.ok(extra.dark.card&&extra.dark.grid&&extra.dark.panel.h<=.5);assert.notEqual(extra.dark.card.bg,design.card.bg,'dark calendar did not change surface');await page.screenshot({path:fileURLToPath(new URL('after-dark-calendar.png',proof))});
 await scope('music');await closePanels();await poll(async()=>await layer().locator('[data-studio-native-slot=calendar] .m3-calendar').count()>0,'calendar reusable on music',30000);await page.waitForTimeout(500);extra.music=await layer().locator('[data-studio-native-slot=calendar]').evaluate(calendarMetrics);assert.ok(extra.music.days===design.days&&extra.music.panel.h<=.5);await page.screenshot({path:fileURLToPath(new URL('after-music-calendar.png',proof))});
 await scope('home');await closePanels();await page.getByRole('button',{name:'手机视图',exact:true}).click();await page.waitForTimeout(650);const mob=layer().locator('[data-studio-native-slot=calendar] .m3-calendar');if(await mob.count()){extra.mobile=await layer().locator('[data-studio-native-slot=calendar]').evaluate(calendarMetrics);assert.ok(extra.mobile.days===design.days&&extra.mobile.grid.w>0&&extra.mobile.panel.h<=.5);await page.screenshot({path:fileURLToPath(new URL('after-mobile-calendar.png',proof))});}else console.log('mobile front hides sidebar calendar under current settings');
}await writeFile(new URL(phase+'-metrics.json',proof),JSON.stringify({live,design,extra},null,2));assert.equal(writes,0);}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}