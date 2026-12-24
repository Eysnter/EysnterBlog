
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

const proof=new URL('../../.local/calendar-mark-parity/',import.meta.url);
const layer=()=>canvas.frameLocator('iframe[data-studio-widget-layer]');
const now=new Date(),month=(x)=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}`,current=month(now),previous=month(new Date(now.getFullYear(),now.getMonth()-1,1));const marked=[3,8,16].filter(d=>d<now.getDate());const dates=Object.fromEntries([...marked.map(d=>[current,d]),...[3,12,21].map(d=>[previous,d])].map(([m,d])=>{const day=m+'-'+String(d).padStart(2,'0');return [day,[{id:'fixture-'+day,title:'示例文章',url:'/posts/design-preview-markdown/',date:day}]]}));const synthetic={postsByDate:dates,activeMonths:[previous,current]};
function markMetrics(e){const c=getComputedStyle(e),dot=getComputedStyle(e,'::after'),r=e.getBoundingClientRect();return {text:e.textContent.trim(),class:e.className,disabled:e.disabled,bg:c.backgroundColor,color:c.color,borderRadius:c.borderRadius,fontFamily:c.fontFamily,fontSize:c.fontSize,fontWeight:c.fontWeight,opacity:c.opacity,width:r.width,height:r.height,cursor:c.cursor,outline:c.outline,boxShadow:c.boxShadow,focusVisible:e.matches(':focus-visible'),title:e.getAttribute('aria-label'),dot:{content:dot.content,bg:dot.backgroundColor,width:dot.width,height:dot.height,radius:dot.borderRadius,position:dot.position,bottom:dot.bottom,left:dot.left,transform:dot.transform,opacity:dot.opacity,display:dot.display},primary:c.getPropertyValue('--primary').trim(),onPrimary:c.getPropertyValue('--on-primary').trim()};}
const getDay=(scope,d)=>scope.locator('.m3-calendar__day--has-posts').filter({hasText:new RegExp('^'+d+'$')}).first();
async function clip(pg,loc,path){await loc.scrollIntoViewIfNeeded();const r=await loc.boundingBox();assert.ok(r&&r.width>0&&r.height>0);return pg.screenshot({path,clip:{x:r.x,y:r.y,width:r.width,height:r.height}});}
try{await mkdir(proof,{recursive:true});assert.ok(marked.length===3,'fixture date range no longer 3/8/16');const pub=(await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json())).appearance_settings;settings=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!==undefined).map(k=>[k,pub[k]]));settings.pageWidgets={...settings.pageWidgets,home:{left:[{id:'calendar',slot:'top'}],right:[]}};const visitor=await browser.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:1});const guest=await visitor.newPage();let dataHits=0;await visitor.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());if(u.origin!==front||!['GET','HEAD'].includes(q.method())||q.resourceType()==='media')return r.abort();if(u.pathname==='/widget-data/calendar.json'){dataHits++;return r.fulfill({json:synthetic});}if(u.pathname==='/'||/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles|widget-data)\//.test(u.pathname))return renderer===front?r.continue():r.fulfill({response:await r.fetch({url:renderer+u.pathname+u.search})});return r.abort()});let publicMetrics,publicImage,publicBox;try{await guest.goto(front+'/',{waitUntil:'domcontentloaded'});const calendar=guest.locator('#calendar:visible').first();await calendar.scrollIntoViewIfNeeded();await calendar.locator('.m3-calendar[data-calendar-state=ready]').waitFor({state:'visible'});await poll(async()=>await calendar.locator('.m3-calendar__day--has-posts').count()===3,'actual hydrated marks from fixture');const card=calendar.locator('xpath=ancestor::widget-layout[1]').locator('.m3-card').first();publicBox=await card.boundingBox();await guest.mouse.move(0,0);await guest.waitForTimeout(350);publicMetrics={};for(const day of marked)publicMetrics[day]=await getDay(calendar,day).evaluate(markMetrics);for(const day of marked){const m=publicMetrics[day];assert.equal(m.bg,'rgba(0, 0, 0, 0)','marked date must not paint a rounded block');assert.equal(m.dot.width,'4px','actual native marker dot width');assert.equal(m.dot.height,'4px','actual native marker dot height');assert.ok(m.dot.content!=='none'&&m.dot.bg!=='rgba(0, 0, 0, 0)'&&m.dot.position==='absolute','actual visible day dot missing');}console.log('PUBLIC synthetic hydration',JSON.stringify({calendarDataRequests:dataHits,card:publicBox,marks:publicMetrics}));publicImage=await clip(guest,card,fileURLToPath(new URL('public-equivalent.png',proof)));await getDay(calendar,3).hover();await guest.waitForTimeout(250);publicMetrics.hover3=await getDay(calendar,3).evaluate(markMetrics);console.log('PUBLIC hover3',JSON.stringify(publicMetrics.hover3));assert.equal(publicMetrics.hover3.bg,publicMetrics[3].bg,'hover must not restore marked block');assert.ok(publicMetrics.hover3.dot.bg!==publicMetrics[3].dot.bg||publicMetrics.hover3.dot.transform!==publicMetrics[3].dot.transform||publicMetrics.hover3.dot.opacity!==publicMetrics[3].dot.opacity||publicMetrics.hover3.color!==publicMetrics[3].color,'hover should emphasize dot or text');assert.ok(dataHits>0);
 // Genuine keyboard focus and selected date state should remain visible without fill.
 await guest.mouse.move(0,0);const monthTitle=calendar.locator('.m3-calendar__title');await monthTitle.focus();await guest.keyboard.press('Tab');await poll(async()=>await getDay(calendar,3).evaluate(e=>e.matches(':focus-visible')),'marked date keyboard focus');const focus=await getDay(calendar,3).evaluate(markMetrics);assert.match(focus.outline,/2px/);await guest.keyboard.press('Space');await poll(async()=>await getDay(calendar,3).evaluate(e=>e.classList.contains('m3-calendar__day--selected')),'selected date actual state');const selected=await getDay(calendar,3).evaluate(markMetrics);assert.equal(selected.bg,'rgba(0, 0, 0, 0)');assert.notEqual(selected.boxShadow,'none');publicMetrics.focus=focus;publicMetrics.selected=selected;
 }finally{await visitor.unrouteAll({behavior:'ignoreErrors'});await visitor.close();}
 settings.layout={...settings.layout,sidebarWidth:publicBox.width/(settings.fonts?.baseFontSize||16)};await page.goto(admin+'/appearance?tab=widgets');await wait(canvas);await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await page.getByRole('combobox',{name:'画布缩放'}).selectOption('1');await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','native design snapshot',30000);const host=widget('calendar');await host.focus();await host.press('Enter');const slot=layer().locator('[data-studio-native-slot=calendar]');await poll(async()=>await slot.locator('.m3-calendar__day--has-posts').count()===3,'actual design marked days',30000);await page.mouse.move(1500,25);await page.waitForTimeout(500);const designMetrics={};for(const day of marked)designMetrics[day]=await getDay(slot,day).evaluate(markMetrics);console.log('DESIGN',JSON.stringify(designMetrics));for(const day of marked){const actual=publicMetrics[day],design=designMetrics[day];for(const key of ['bg','color','borderRadius','fontFamily','fontSize','fontWeight','opacity','cursor','disabled'])assert.equal(design[key],actual[key],day+' '+key+' style differs');assert.ok(Math.abs(actual.width-design.width)<.6&&Math.abs(actual.height-design.height)<.6,'day cell width/height mismatch '+day);assert.deepEqual(design.dot,actual.dot,'dot style mismatch '+day);}
 const box=await host.boundingBox();assert.ok(Math.abs(box.width-publicBox.width)<1,'exact-width host mismatch');const designImage=await clip(page,host,fileURLToPath(new URL('design-equivalent.png',proof)));const metaA=await sharp(publicImage).metadata(),metaB=await sharp(designImage).metadata();const left=metaA.width,right=metaB.width,h=Math.max(metaA.height,metaB.height),gap=24;const label=Buffer.from(`<svg width="${left+right+gap}" height="38"><rect width="100%" height="100%" fill="#f3f3f6"/><text x="${left/2}" y="25" text-anchor="middle" font-family="Arial,Microsoft YaHei,sans-serif" font-size="15" fill="#252333">公开前台（隔离示例数据）</text><text x="${left+gap+right/2}" y="25" text-anchor="middle" font-family="Arial,Microsoft YaHei,sans-serif" font-size="15" fill="#252333">后台原寸设计示例</text></svg>`);await sharp({create:{width:left+right+gap,height:h+38,channels:4,background:'#f3f3f6'}}).composite([{input:label,top:0,left:0},{input:publicImage,top:38,left:0},{input:designImage,top:38,left:left+gap}]).png().toFile(fileURLToPath(new URL('calendar-mark-comparison.png',proof)));await writeFile(new URL('metrics.json',proof),JSON.stringify({publicMetrics,designMetrics,publicBox,box,dataHits},null,2));// Separate actual public visitor: include today's synthetic publication and validate on-primary contrast and forced-colors.
 const todayDate=current+'-'+String(now.getDate()).padStart(2,'0'),todaySynthetic={...synthetic,postsByDate:{...synthetic.postsByDate,[todayDate]:[{id:'fixture-today',title:'示例文章',url:'/posts/design-preview-markdown/',date:todayDate}]}};const contrast=await browser.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:1});const cg=await contrast.newPage();await contrast.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());if(u.origin!==front||!['GET','HEAD'].includes(q.method())||q.resourceType()==='media')return r.abort();if(u.pathname==='/widget-data/calendar.json')return r.fulfill({json:todaySynthetic});if(u.pathname==='/'||/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles|widget-data)\//.test(u.pathname))return renderer===front?r.continue():r.fulfill({response:await r.fetch({url:renderer+u.pathname+u.search})});return r.abort()});try{await cg.goto(front+'/',{waitUntil:'domcontentloaded'});const cc=cg.locator('#calendar:visible').first();await cc.scrollIntoViewIfNeeded();const td=cc.locator('.m3-calendar__day--today.m3-calendar__day--has-posts');await td.waitFor({state:'visible'});const today=await td.evaluate(markMetrics);assert.equal(today.dot.width,'4px');assert.equal(today.dot.height,'4px');assert.equal(today.dot.bg,today.color,'today dot does not use on-primary contrast');assert.notEqual(today.dot.bg,today.bg,'today dot invisible against primary fill');await clip(cg,cc.locator('xpath=ancestor::widget-layout[1]').locator('.m3-card').first(),fileURLToPath(new URL('public-today-post.png',proof)));await cg.emulateMedia({forcedColors:'active'});const forced=await getDay(cc,3).evaluate(markMetrics);assert.ok(forced.dot.bg!=='rgba(0, 0, 0, 0)'&&forced.dot.width==='4px','forced colors marker missing');await cg.emulateMedia({forcedColors:'none'});await cg.evaluate(()=>localStorage.setItem('theme','dark'));await cg.reload({waitUntil:'domcontentloaded'});await cc.scrollIntoViewIfNeeded();await cc.locator('.m3-calendar__day--today.m3-calendar__day--has-posts').waitFor({state:'visible'});const dark=await getDay(cc,3).evaluate(markMetrics),darkToday=await td.evaluate(markMetrics);assert.equal(dark.bg,'rgba(0, 0, 0, 0)');assert.equal(dark.dot.width,'4px');assert.notEqual(dark.dot.bg,publicMetrics[3].dot.bg,'dark theme dot failed to change');assert.equal(darkToday.dot.bg,darkToday.color);await clip(cg,cc.locator('xpath=ancestor::widget-layout[1]').locator('.m3-card').first(),fileURLToPath(new URL('public-dark-dot.png',proof)));console.log('today/dark/forced',JSON.stringify({today,dark,darkToday,forced}));await writeFile(new URL('contrast-metrics.json',proof),JSON.stringify({today,dark,darkToday,forced},null,2));}finally{await contrast.unrouteAll({behavior:'ignoreErrors'});await contrast.close();}
 await page.getByRole('button',{name:'手机视图',exact:true}).click();await page.waitForTimeout(650);const mobileDay=getDay(layer().locator('[data-studio-native-slot=calendar]'),3);if(await mobileDay.count()){const m=await mobileDay.evaluate(markMetrics);assert.equal(m.bg,'rgba(0, 0, 0, 0)');assert.equal(m.dot.width,'4px');assert.equal(m.dot.height,'4px');await page.screenshot({path:fileURLToPath(new URL('design-mobile-dot.png',proof))});console.log('mobile dot',JSON.stringify(m));}else console.log('mobile actual sidebar hidden by configured layout');
 assert.equal(writes,0);assert.deepEqual(leaks,[]);assert.deepEqual(mutations,[]);console.log('PASS exact native marked dates 3/8/16, public synthetic hydration and hover, same-width design snapshot');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}