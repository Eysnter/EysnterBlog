

import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const front='http://127.0.0.1:13471',candidate=process.env.COPY_FRONT,admin='http://127.0.0.1:15173';
const item=(id,clockStyle)=>({id,slot:'top',...(clockStyle?{clockStyle}:{})});
let settings={theme:{siteTheme:'island-journal',defaultMode:'light'},island:{showHudClock:true,clockStyle:'analog',sidebarEnable:true,sidebarArrangement:'dual',collapseEmptySidebars:false},pageWidgets:{home:{left:[item('profile')],right:[item('tags')]}},islandPageWidgets:{home:{left:[item('tags')],right:[item('stats')]}}};
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1700,height:1000},reducedMotion:'reduce'});
assert.match(process.env.COPY_ADMIN,/^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(candidate,/^http:\/\/127\.0\.0\.1:\d+$/);
const posted=[],writes=[],errors=[];
await context.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
 if(u.origin===front){
  if(path.startsWith('/_appearance-preview/')){
   if(method==='POST'){posted.push(req.postDataJSON());try{return route.fulfill({response:await route.fetch({url:candidate+path+u.search,headers:{'content-type':'application/json',Origin:admin}})})}catch(e){console.log('preview fetch error',e.message);return route.abort();}}
   if(method==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':admin,'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'Content-Type'}});
  }
  if(method==='GET'&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path)&&req.resourceType()!=='media')return route.fulfill({response:await route.fetch({url:candidate+path+u.search})});
  return route.abort();
 }
 if(u.origin!==admin)return route.abort();
 if(!path.includes('/api/v1/'))return method==='GET'?route.fulfill({response:await route.fetch({url:process.env.COPY_ADMIN+path+u.search})}):route.abort();
 if(path.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'widget-copy-test-only'}});
 if(method==='PUT'&&path.endsWith('/site-config/appearance')){
  settings=req.postDataJSON().settings;
  return route.fulfill({json:{settings}});
 }
 if(method!=='GET'){writes.push(method+' '+path);return route.fulfill({status:405,json:{}});}
 return route.fulfill({json:path.endsWith('/users/me')?{id:17,username:'fixture',is_superuser:true,is_active:true}:path.endsWith('/site-config/appearance')?{settings}:{}});
});
async function direct(scope,{layout,style='analog',enabled=true,width=1440,theme='island-journal'}={}){
 const appearance={theme:{siteTheme:theme},island:{showHudClock:enabled,clockStyle:style,sidebarEnable:true,sidebarArrangement:'dual'},islandPageWidgets:{[scope]:layout??{left:[item('profile')],right:[item('stats')]}},pageWidgets:{[scope]:layout??{left:[item('profile')],right:[item('stats')]}}};
 const res=await fetch(candidate+'/_appearance-preview/',{method:'POST',headers:{'Content-Type':'application/json',Origin:admin},body:JSON.stringify({page:scope,purpose:'design',siteTheme:theme,mode:'light',viewport:width===390?'mobile':'desktop',appearance})});
 assert.equal(res.status,200);return (await res.json()).html;
}
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
const wait=async (fn,msg,timeout=20000)=>{let result;const until=Date.now()+timeout;while(Date.now()<until){try{result=await fn();if(result)return result;}catch{}await page.waitForTimeout(150)}throw Error(msg+' '+JSON.stringify(result))};
const side=(col)=>page.locator('[data-studio-column="'+col+'"]');
const viewport=page.locator('.ws-viewport');
const point=async (el,ratio=.25)=>{const r=await el.boundingBox(),v=await viewport.boundingBox();assert.ok(r&&v);return {x:Math.max(v.x+8,Math.min(r.x+r.width/2,v.x+v.width-8)),y:Math.max(v.y+8,Math.min(r.y+r.height*ratio,v.y+v.height-8))}};
const move=async (source,target)=>{await source.scrollIntoViewIfNeeded();const a=await point(source);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(a.x+12,a.y+8,{steps:5});await wait(async()=>await viewport.getAttribute('data-pointer-dragging')==='true','clock ordinary pointer drag',5000);const b=await point(target,.1);await page.mouse.move(b.x,b.y,{steps:10});await page.waitForTimeout(150);await page.mouse.up()};
try {
 page.setDefaultTimeout(9000);
 page.on('console',m=>{if(/same key|two children/i.test(m.text()))errors.push(m.text())});
 await page.goto(admin+'/appearance?tab=widgets');
 const pick=id=>page.locator('[data-studio-widget="'+id+'"]');
 const action=name=>page.locator('.ws-inspector').getByRole('button',{name});
 await pick('tags').click();
 await action('添加副本').click();
 const copy=page.locator('[data-studio-widget^="tags-copy-"]');
 const id=await copy.getAttribute('data-studio-widget');
 assert.match(id,/^tags-copy-[0-9a-f]{16}$/);
 await action('移至中央').click();
 const box=page.locator('[data-studio-center-box="'+id+'"]');
 await box.waitFor({state:'attached'});
 await box.click();
 const title=page.locator('.ws-inspector label').filter({hasText:'组件标题'}).locator('input');
 await title.fill('Test copy');
 const frame=page.locator('iframe.wsp-live-center');
 assert.equal(await frame.getAttribute('sandbox'),'allow-scripts');
 assert.ok(await frame.evaluate(e=>e.hasAttribute('credentialless')));
 const wide=frame.contentFrame().locator('[data-island-center-module="'+id+'"]');
 await wait(async()=> (await wide.innerText({timeout:1000})).includes('Test copy'),'wide title');
 assert.equal(await pick('tags').count(),1);
 console.log('side original + center copy OK');
 await page.getByRole('button',{name:'保存配置',exact:true}).filter({visible:true}).first().click();
 await wait(()=>settings.islandPageWidgets.home.center?.some(row=>row.id===id&&row.customTitle==='Test copy'),'mock save');
 await page.reload();
 await box.waitFor({state:'attached'});
 await wait(async()=> (await wide.innerText({timeout:1000})).includes('Test copy'),'reloaded title');
 await box.click();
 console.log('mock save and reload OK');
 await action('移到右栏').click();
 await copy.waitFor();
 await box.waitFor({state:'detached'});
 await copy.click();
 await wait(async()=>await page.locator('iframe[data-studio-widget-layer]').first().contentFrame().locator('[data-island-widget="'+id+'"]').count()===1,'native sidebar SSR');
 await move(copy,pick('tags'));
 await wait(async()=>await side('left').locator('[data-studio-widget="'+id+'"]').count()===1,'drag copy to left');
 assert.equal(await copy.count(),1);
 await copy.click();
 await action('恢复此组件默认').click();
 await action('移除组件').click();
 await copy.waitFor({state:'detached'});
 assert.equal(await pick('tags').count(),1);
 const rhythm='dash-rhythm-copy-0123456789abcdef';
 const layout={clockPlacementVersion:1,left:[item('tags')],right:[item('dash-rhythm')],center:[{...item(id),customTitle:'Wide tags'},{...item(rhythm),customTitle:'Wide rhythm'}]};
 const preview=await context.newPage();
 for(const theme of ['island-journal','shirone'])for(const width of [1440,390]){
  await preview.setViewportSize({width,height:900});
  const html=await direct('home',{layout,theme,width});
  const info=await preview.evaluate(({html,id,rhythm})=>{
   const doc=new DOMParser().parseFromString(html,'text/html');
   const ids=Array.from(doc.querySelectorAll('[id]'),e=>e.id);
   return {wide:[id,rhythm].map(key=>doc.querySelectorAll('[data-island-center-module="'+key+'"]').length),
    sides:['tags','dash-rhythm'].map(key=>doc.querySelectorAll('[data-island-widget="'+key+'"]').length),
    duplicates:ids.filter((x,i)=>ids.indexOf(x)!==i&&/tags|rhythm/.test(x))};
  },{html,id,rhythm});
  console.log(theme,width,info);
  assert.deepEqual(info.wide,theme==='shirone'?[0,0]:[1,1]);
  if(theme!=='shirone')assert.deepEqual(info.sides,[1,1]);
  if(theme==='shirone'){
   const baseline=await direct('home',{layout:{...layout,center:[]},theme,width});
   assert.equal(html.split('id="tags"').length,baseline.split('id="tags"').length);
   assert.ok(!html.includes('data-design-widget="'+id+'"'));
  }else assert.deepEqual(info.duplicates,[]);
 }
 await page.setViewportSize({width:390,height:844});
 const close=page.getByRole('button',{name:'关闭属性',exact:true});
 if(await close.isVisible())await close.click();
 await pick('tags').click();
 await action('添加副本').click();
 await copy.waitFor({state:'attached'});
 assert.equal(await copy.count(),1);
 console.log('390px workbench OK');
 assert.deepEqual(writes,[]);
 assert.deepEqual(errors,[]);
 console.log('PASS copy, selection, settings, movement, reset, removal and isolation');
} catch(e){console.log(await page.locator('body').innerText().then(t=>t.slice(-550)),errors,posted.length);throw e}finally{await browser.close()}
