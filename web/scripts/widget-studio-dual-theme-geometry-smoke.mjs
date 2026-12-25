import {chromium} from '@playwright/test';
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471',renderer=process.env.STUDIO_FIXTURE_FRONT || front;
const settings={theme:{siteTheme:'shirone'},sidebar:{profileCardStyle:'reference'},pageWidgets:{home:{left:[{id:'announcement',slot:'top'},{id:'music',slot:'top'},{id:'stats',slot:'sticky'}],right:[{id:'profile',slot:'top'},{id:'tags',slot:'sticky',collapseAfter:6},{id:'calendar',slot:'sticky'}]}}};
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:2048,height:1049},deviceScaleFactor:1});
const page=await context.newPage();const requests=[],mutations=[],errs=[],leaks=[];
page.on('pageerror',e=>errs.push(e.message.slice(0,180)));
await context.route('**/*',async route=>{
const req=route.request(),u=new URL(req.url()),m=req.method(),p=u.pathname;
if(req.resourceType()==='media'||/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(p)||/\/music\/url\//.test(p))return route.abort();
if(u.origin===front){
 if (p==='/_appearance-preview/'||p==='/_appearance-preview'){
  if(m==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
  if(m==='POST'){
   const h=await req.allHeaders();if(h.cookie||h.authorization)leaks.push('credential');
   const b=req.postDataJSON(); const start=Date.now();const r=await route.fetch({url:renderer+p+u.search});const j=await r.json().catch(()=>({}));requests.push({markers:(j.html?.match(/data-design-widget=/g)||[]).length,centerMarkers:(j.html?.match(/data-center-card=/g)||[]).length,purpose:b.purpose,theme:b.siteTheme||b.appearance?.theme?.siteTheme,scope:b.page,status:r.status(),durationMs:Date.now()-start,htmlSize:j.html?.length||0});
   return route.fulfill({response:r});
  }
 }
 if(m!=='GET'&&m!=='HEAD'&&m!=='OPTIONS'){mutations.push(m+' '+p);return route.abort();}
 if(/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(p))return renderer===front?route.continue():route.fulfill({response:await route.fetch({url:renderer+p+u.search})});
 return route.abort();
}
if(u.origin!==admin)return route.abort();
if(!p.includes('/api/v1/')){if(!['GET','HEAD','OPTIONS'].includes(m)){mutations.push(m+' '+p);return route.abort();}return route.continue();}
let data={};if(p.endsWith('/auth/refresh'))data={access_token:'fixture-audit-no-real-auth'};
else if(p.endsWith('/users/me'))data={id:17,username:'fixture',is_superuser:true,is_active:true};
else if(p.endsWith('/site-config/appearance')){if(m==='PUT'){mutations.push('PUT intercepted');return route.fulfill({status:405,json:{}})}data={settings};}
else if(!['GET','HEAD','OPTIONS'].includes(m)){mutations.push(m+' '+p);return route.fulfill({status:405,json:{}});}
return route.fulfill({json:data});
});
async function boxes(){return page.evaluate(()=>Object.fromEntries(['.ws-studio','.ws-desk','.ws-canvas','.ws-island-stage','.ws-viewport','.ws-paper-window','.ws-island-frame-wrap','.ws-island-frame-wrap iframe','.ws-island-cols','.ws-proof'].flatMap(s=>{const e=document.querySelector(s);if(!e)return [];const r=e.getBoundingClientRect(),c=getComputedStyle(e);return [[s,{w:Math.round(r.width),h:Math.round(r.height),y:Math.round(r.top),scrollH:e.scrollHeight,display:c.display,flex:c.flex,overflow:c.overflow,clientH:e.clientHeight}]]})))}
async function state(){return {full:await page.evaluate(()=>!!document.fullscreenElement),markers:await page.locator('.ws-canvas [data-studio-widget]').count(),centerButton:await page.getByRole('button',{name:'主栏模块',exact:true}).count(),pageButton:await page.getByRole('button',{name:'页面布局',exact:true}).count(),cols:await page.locator('.ws-island-col-strip').count(),boxes:await boxes()}}
import assert from 'node:assert/strict';
const outer=()=>page.locator('.ws-paper');
const center=()=>page.frameLocator('iframe.wsp-live-center');
const widget=id=>page.locator('[data-studio-widget="'+id+'"]');
const col=id=>page.locator('[data-studio-column="'+id+'"]');
const allIds=async id=>col(id).locator('[data-studio-widget]').evaluateAll(es=>es.map(e=>e.dataset.studioWidget));
const sleep=ms=>page.waitForTimeout(ms);
async function until(fn,label,timeout=30000){let t=Date.now()+timeout;while(Date.now()<t){try{if(await fn())return;}catch{}await sleep(100);}throw Error('timeout: '+label)}
async function settle(theme,scope='home'){
 await until(async()=>await outer().getAttribute('data-site-theme')===theme&&await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready'&&await page.locator('.wsp-page-content[data-preview-scope="'+scope+'"][data-preview-status="ready"]').count()===1&&await center().locator('#swup-container').count()===1,'ready '+theme+' '+scope);
 if(theme==='island-journal')await until(async()=>await center().locator('html[data-site-theme="island-journal"]').count()===1,'native island center');
 if(theme==='island-journal'){const marker={home:'home-post-card',post:'post-body-card',friends:'friends-hero',circle:'circle-hero',music:'music-header',dashboard:'dashboard-hero',skills:'skills-main'}[scope];if(marker)await until(async()=>await center().locator('[data-center-card="'+marker+'"]').count()>0,'native scope marker '+scope);}
 assert.equal(await page.locator('.ws-island-col-strip,.ws-island-stage,.ws-island-frame-wrap').count(),0);
 assert.equal(await page.locator('.ws-paper').count(),1);
}
async function showTheme(name,theme,scope='home'){await page.getByRole('button',{name,exact:true}).click();await settle(theme,scope);}
async function zm(label){await sleep(300);let d=await page.evaluate(()=>{let v=document.querySelector('.ws-viewport'),w=document.querySelector('.ws-paper-window'),p=document.querySelector('.ws-paper');return {viewport:Math.round(v?.clientWidth||0),paper:Math.round(w?.getBoundingClientRect().width||0),logical:Math.round(p?.offsetWidth||0),logicalH:Number(p?.dataset.logicalHeight),h:Math.round(v?.clientHeight||0),y:Math.round(v?.getBoundingClientRect().y||0),bottom:Math.round(v?.getBoundingClientRect().bottom||0),scale:Number(document.querySelector('[data-studio-dimensions]')?.textContent.match(/(\d+)%/)?.[1]),mode:document.querySelector('.ws-zoom')?.value,full:!!document.fullscreenElement,theme:p?.dataset.siteTheme}});
 console.log(label,JSON.stringify(d));if(['readable','device','fit'].includes(d.mode))assert.ok(d.paper<=d.viewport+2,label+' overflow '+d.paper+'>'+d.viewport);return d}
async function closeInspector(){if(await page.locator('.ws-inspector').isVisible())await page.getByRole('button',{name:'关闭属性',exact:true}).click()}
try{
 await page.goto(admin+'/appearance?tab=widgets',{waitUntil:'domcontentloaded',timeout:25000});await settle('shirone');
 const z=page.getByLabel('画布缩放',{exact:true});await z.selectOption('readable');const a=await zm('SHIRONE_AUTO_2048');await z.selectOption('device');const b=await zm('SHIRONE_DEVICE_2048');assert.ok(a.scale>b.scale);assert.equal(a.logical,b.logical);
 await showTheme('海岛手账','island-journal');await z.selectOption('readable');const c=await zm('ISLAND_AUTO_2048');await z.selectOption('device');const d=await zm('ISLAND_DEVICE_2048');assert.ok(c.scale>d.scale);assert.equal(c.logical,d.logical);assert.equal(c.logicalH,d.logicalH);
 await z.selectOption('readable');assert.equal(await widget('announcement').count(),1);assert.equal(await widget('tags').count(),1);await widget('announcement').click();assert.ok(await page.locator('.ws-inspector').isVisible());assert.equal(await widget('announcement').getAttribute('aria-pressed'),'true');assert.ok(await page.getByText('卡片背景',{exact:true}).isVisible());assert.ok(await page.getByText('外观与显隐',{exact:true}).isVisible());await closeInspector();
 // Preserve selection and card order in the shared editor without any real save.
 await widget('music').dragTo(widget('announcement'),{targetPosition:{x:30,y:3}});await until(async()=>JSON.stringify((await allIds('left')).slice(0,2))===JSON.stringify(['music','announcement']),'island drag reorder');
 await widget('music').dragTo(widget('profile'),{targetPosition:{x:30,y:4}});await until(async()=>!(await allIds('left')).includes('music')&&(await allIds('right')).includes('music'),'cross-column dragged');
 console.log('ISLAND_DRAG',JSON.stringify({left:await allIds('left'),right:await allIds('right')}));
 await showTheme('Shirone','shirone');assert.ok((await allIds('right')).includes('music'));await showTheme('海岛手账','island-journal');
 const cards=center().locator('[data-center-card="home-post-card"][data-center-card-instance]');
 await until(async()=>await cards.count()>=2,'two distinct article markers');
 const first=await cards.first().getAttribute('data-center-card-instance'),second=await cards.nth(1).getAttribute('data-center-card-instance');assert.notEqual(first,second);
 await cards.first().click();await until(async()=>await center().locator('[data-studio-center-selected]').count()===1&&await center().locator('[data-studio-center-selected]').getAttribute('data-center-card-instance')===first,'first article selection');
 await page.mouse.move(2,2);await sleep(200);assert.equal(await center().locator('[data-studio-center-selected]').count(),1);
 await cards.nth(1).click();await until(async()=>await center().locator('[data-studio-center-selected]').count()===1&&await center().locator('[data-studio-center-selected]').getAttribute('data-center-card-instance')===second,'second article selection');
 console.log('ISLAND_ARTICLE_SELECTION',first,second);await closeInspector();
 await page.getByRole('button',{name:'全屏编辑',exact:true}).click();let f=await zm('ISLAND_FULL');assert.ok(f.full&&f.h>650);
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('post');await settle('island-journal','post');f=await zm('ISLAND_FULL_POST');assert.ok(f.full&&f.h>650);await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();
 for(const scope of ['default','home','post','friends','circle','music','skills','dashboard']){await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption(scope);await settle('island-journal',scope);await until(()=>requests.some(x=>x.theme==='island-journal'&&x.scope===scope&&x.status===200),'SSR '+scope);console.log('ISLAND_SCOPE',scope,'side',await page.locator('.ws-widget[data-studio-widget]').count(),'center',await center().locator('[data-center-card]').count());}
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');await settle('island-journal');
 await page.setViewportSize({width:1200,height:800});let g=await zm('ISLAND_RESIZED');await page.getByRole('button',{name:'组件属性',exact:true}).click();let h=await zm('ISLAND_INSPECTOR');assert.ok(h.viewport<g.viewport&&h.paper<g.paper);await closeInspector();
 await showTheme('Shirone','shirone');g=await zm('SHIRONE_RESIZED');await page.getByRole('button',{name:'组件属性',exact:true}).click();h=await zm('SHIRONE_INSPECTOR');assert.ok(h.viewport<g.viewport&&h.paper<g.paper);await closeInspector();
 await showTheme('海岛手账','island-journal');await page.setViewportSize({width:390,height:844});await zm('ISLAND_MOBILE_390');await page.setViewportSize({width:320,height:720});const m=await zm('ISLAND_MOBILE_320');assert.ok(m.h>100);
 assert.deepEqual(mutations,[]);assert.deepEqual(leaks,[]);assert.deepEqual(errs,[]);assert.ok(requests.every(r=>r.purpose==='design'));console.log('PASS shared Island workbench and geometry',JSON.stringify(requests));
}catch(e){console.log('REGRESSION_FAIL',e.stack?.slice(0,1800),'REQUESTS',JSON.stringify(requests));process.exitCode=1;}finally{await context.unrouteAll({behavior:'ignoreErrors'}).catch(()=>{});await browser.close();}
