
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

const proof=new URL('../../.local/profile-gallery/',import.meta.url);
const styles=['shirone','reference','witchcat','minimal'];
const results={};
const profileSelector=s=>s==='shirone'?'[data-studio-native-slot=profile] .m3-profile:not(.m3-profile--reference):not(.m3-profile--witchcat):not(.m3-profile--minimal)':'[data-studio-native-slot=profile] .m3-profile--'+s;
const choice=v=>inspector.locator('[data-style-kind="profile"][data-style-value="'+v+'"]');
const gallery=()=>inspector.locator('.style-choices').filter({has:page.locator('[data-style-kind=profile][data-style-value=reference]')});
const layer=()=>canvas.frameLocator('iframe[data-studio-widget-layer]');
const r=el=>el.evaluate(e=>e.getBoundingClientRect().toJSON());
const within=(inner,outer,t=1)=>inner.left>=outer.left-t&&inner.right<=outer.right+t&&inner.top>=outer.top-t&&inner.bottom<=outer.bottom+t;
async function actualProfile(style){
 await poll(async()=>await layer().locator(profileSelector(style)).count()>0,'native content did not update '+style,30000);
 const card=layer().locator(profileSelector(style));
 return await card.evaluate(e=>({className:e.className,stats:e.querySelectorAll('.m3-profile__ref-stats').length,h:e.getBoundingClientRect().height}));
}
async function imageMetrics(thumb){
 // Preserve independent decode checks whether the public raster comes via a secure iframe or a credentialless fetched blob.
 await thumb.locator('img,iframe').first().waitFor({state:'attached',timeout:30000}); const im=thumb.locator('img').first(),ifr=thumb.locator('iframe').first();
 const target=await im.count()?im:ifr.contentFrame().locator('img').first();
 await poll(async()=>await target.evaluate(e=>e.complete&&e.naturalWidth>0&&e.naturalHeight>0&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0),'avatar failed decode',30000);
 const data=await target.evaluate(async e=>{await e.decode();const s=getComputedStyle(e),rr=e.getBoundingClientRect();return {naturalW:e.naturalWidth,naturalH:e.naturalHeight,w:rr.width,h:rr.height,fit:s.objectFit,position:s.objectPosition,src:e.src,currentSrc:e.currentSrc,rect:rr.toJSON()}});
 const imgBounds=await im.count()?await r(im):await r(ifr); assert.ok(originalAvatar,'public SSR original avatar not found'); if(data.src.startsWith('blob:')||data.src.startsWith('data:')){assert.equal(await target.getAttribute('data-public-avatar-src'),originalAvatar);const bytes=await target.evaluate(async e=>Array.from(new Uint8Array(await (await fetch(e.currentSrc||e.src)).arrayBuffer())));const canonical=await fetch(originalAvatar).then(r=>r.arrayBuffer());assert.deepEqual(Buffer.from(bytes),Buffer.from(canonical),'thumbnail image bytes differ from public original');}else assert.equal(data.src,originalAvatar,'thumbnail src differs from published avatar');
 if(await ifr.count()){assert.equal(await ifr.getAttribute('sandbox'),'');assert.ok(await ifr.evaluate(e=>e.hasAttribute('credentialless')));}
 assert.ok(data.w>0&&data.h>0,'zero decoded image geometry');
 assert.ok(imgBounds.width>0&&imgBounds.height>0,'zero image screen box');
 assert.ok(data.fit==='contain'||Math.abs(data.naturalW/data.naturalH-data.w/data.h)<.02,'image source aspect ratio cropped');
 assert.ok(/center|50%/.test(data.position),'image not centered: '+data.position);
 return {...data,imgBounds};
}
async function pixelStats(png,rect,origin,label){
 const meta=await sharp(png).metadata();
 const x=Math.max(0,Math.ceil(rect.left-origin.left+rect.width*.1)),y=Math.max(0,Math.ceil(rect.top-origin.top+rect.height*.1));
 const w=Math.max(1,Math.min(meta.width-x,Math.floor(rect.width*.8))),h=Math.max(1,Math.min(meta.height-y,Math.floor(rect.height*.8)));
 assert.ok(w>8&&h>8,label+' sample too small');
 const {data,info}=await sharp(png).extract({left:x,top:y,width:w,height:h}).removeAlpha().raw().toBuffer({resolveWithObject:true});
 let dark=0,mean=0,mean2=0;for(let i=0;i<data.length;i+=info.channels){const v=(data[i]+data[i+1]+data[i+2])/3; if(v<178)dark++;mean+=v;mean2+=v*v;}
 const n=w*h,fraction=dark/n,deviation=Math.sqrt(Math.max(0,mean2/n-(mean/n)**2));
 const sample={fraction,deviation,w,h};assert.ok(fraction>.025&&deviation>14,label+' visual pixels are blank: '+JSON.stringify(sample));return sample;
}
async function measure(label){
 const row=[];
 const p=await r(inspector);
 const opts=inspector.locator('[data-style-kind="profile"]');
 assert.equal(await opts.count(),4);
 for(const s of styles){
  const b=choice(s),holder=b.locator('.sc-art'),thumb=b.locator('[data-profile-thumbnail]');
  await thumb.waitFor({state:'visible'}); await b.scrollIntoViewIfNeeded();
  const card=thumb.locator('.wsp-profile').first();
  const cardBox=await card.count()?await r(card):await r(thumb),holderBox=await r(holder),outer=await r(b),img=await imageMetrics(thumb);
  assert.ok(within(img.imgBounds,holderBox,1),s+' avatar extends outside thumbnail');
  assert.ok(within(cardBox,holderBox,1),s+' actual profile card clipped by thumbnail');
  const stats=await thumb.locator('[data-mini-profile-stats],.wsp-profile-stats').count();
  assert.equal(stats,s==='reference'?1:0,s+' stats row wrong');
  assert.ok(outer.left>=p.left&&outer.right<=p.right+1,s+' overflows inspector');
  const screen=await b.screenshot({path:fileURLToPath(new URL(label+'-'+s+'.png',proof))}); const pixels=await pixelStats(screen,img.imgBounds,await r(b),label+' '+s); row.push({style:s,card:cardBox,holder:holderBox,outer,stats,pixels,img:{...img,src:undefined,currentSrc:undefined},sourceFingerprint:img.src.startsWith('blob:')?'blob':img.src.startsWith('data:')?'data':'public'});
 }
 assert.deepEqual([...new Set(row.map(x=>x.img.naturalW+'x'+x.img.naturalH))].length,1,'thumbnails decode different avatar dimensions');
 results[label]={inspector:p,row};
 const galleryPng=await gallery().screenshot({path:fileURLToPath(new URL(label+'-gallery.png',proof))});const gg=await r(gallery()); for(const z of row){const bb=choice(z.style);const im=bb.locator('[data-mini-profile-avatar] img').first();const ifr=bb.locator('[data-mini-profile-avatar] iframe').first();const rect=await im.count()?await r(im):await r(ifr);z.galleryPixels=await pixelStats(galleryPng,rect,gg,label+' gallery '+z.style);}
 console.log(label,JSON.stringify(row.map(x=>({style:x.style,w:x.img.imgBounds.width,h:x.img.imgBounds.height,natural:[x.img.naturalW,x.img.naturalH],fit:x.img.fit,stats:x.stats,cardH:x.card.height,holderH:x.holder.height}))));
}
try{
 await mkdir(proof,{recursive:true});
 const pub=(await fetch('http://127.0.0.1:18001/api/v1/site-config/public').then(r=>r.json())).appearance_settings;
 settings=Object.fromEntries(['theme','layout','fonts','article','sidebar','pageWidgets','banner'].filter(k=>pub[k]!==undefined).map(k=>[k,pub[k]]));
 await page.setViewportSize({width:1733,height:1484});
 await page.goto(admin+'/appearance?tab=widgets');
 await wait(canvas);await selectWidget('profile');
 await poll(async()=>await page.locator('.ws-studio').getAttribute('data-public-preview-status')==='ready','public data ready',45000);
 console.log('avatar source class',originalAvatar?new URL(originalAvatar).pathname.replace(/[^/]+$/,'<file>'):'empty'); await measure('after-desktop'); await inspector.evaluate(e=>{e.style.width='349px';e.style.maxWidth='349px'});await measure('after-349px');await inspector.evaluate(e=>{e.style.removeProperty('width');e.style.removeProperty('max-width')});
 await inspector.screenshot({path:fileURLToPath(new URL('after-inspector.png',proof))});
 for(const s of styles){
   await choice(s).click();assert.equal(await choice(s).getAttribute('aria-pressed'),'true');
   results['canvas-'+s]=await actualProfile(s);
 }
 assert.equal(writes,0);
 const full=page.getByRole('button',{name:'全屏编辑',exact:true});
 await full.click();assert.ok(await page.evaluate(()=>!!document.fullscreenElement));
 await measure('after-fullscreen');
 await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();
 const save=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));
 await page.getByRole('button',{name:'保存配置',exact:true}).click();await save;
 assert.equal(writes,1);assert.equal(settings.sidebar.profileCardStyle,'minimal');
 await page.reload();await wait(canvas);await selectWidget('profile');
 await poll(async()=>await choice('minimal').getAttribute('aria-pressed')==='true','saved style selected');
 await actualProfile('minimal');
 await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(700);
 await measure('after-mobile');
 await page.screenshot({path:fileURLToPath(new URL('after-mobile.png',proof))});
 await page.setViewportSize({width:1733,height:1484}); await page.evaluate(()=>localStorage.setItem('eysnter:admin-ui-font:v1','serif'));await page.reload();await wait(canvas);await selectWidget('profile');await measure('after-serif'); assert.deepEqual(mutations,[]);assert.deepEqual(leaks,[]);
 await writeFile(new URL('after-metrics.json',proof),JSON.stringify(results,null,2));
 console.log('PASS public profile 4 choices decoded with all styles native canvas, fullscreen/mobile, isolated save & reload');
}catch(e){ await page.screenshot({path:fileURLToPath(new URL('failure.png',proof))});throw e;}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
