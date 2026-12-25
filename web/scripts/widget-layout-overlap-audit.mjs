
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {WIDGET_CATALOG,PAGE_SCOPE_LIST,getAvailableWidgetsForScope,DEFAULT_PAGE_WIDGETS} from '../../admin/src/utils/pageWidgetsCatalog.ts';
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471',renderer=process.env.STUDIO_FIXTURE_FRONT||front;
const out=new URL('../../.local/layout-overlap-audit/',import.meta.url);
let settings={sidebar:{profileCardStyle:'reference'},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'},{id:'announcement',slot:'top'}],right:[{id:'tags',slot:'sticky',collapseAfter:6}]}}};
let writes=0,publicReads=0,forceUnavailable=false;
const mutations=[],leaks=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:1});
const page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));
const token='fixture-widget-studio-v2-token';
async function fixtureRoute(route){
 const req=route.request(),u=new URL(req.url()),method=req.method(),path=u.pathname;
 if(req.resourceType()==='media'||/\.(?:mp3|flac|ogg|m4a|wav|mp4|webm)\x24/i.test(path)||path.includes('/assets/music/'))return route.abort();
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

const scope=page.getByRole('combobox',{name:'页面组件作用域'});
const findings=[];
async function inspect(label){
 const data=await page.locator('.ws-studio').evaluate(root=>{
  const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
  const wrap=root.querySelector('.pwm-scope-select-wrap'),select=wrap.querySelector('select'),icon=wrap.querySelector('svg');
  const style=getComputedStyle(select),wstyle=getComputedStyle(wrap);
  const wr=rect(wrap),sr=rect(select),ir=rect(icon);
  const controls=[...root.querySelectorAll('.ws-command button,.ws-command select,.ws-command summary')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&(!e.closest('details:not([open])')||e.closest('details:not([open])').querySelector(':scope>summary')?.contains(e))).map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),...rect(e)}));
  const intersections=(a,b)=> Math.min(a.right,b.right)-Math.max(a.x,b.x)>1&& Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1;
  const collisions=[];for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++)if(intersections(controls[i],controls[j]))collisions.push([controls[i].label,controls[j].label]);
  const parent=root.querySelector('.ws-page-grid'), cols=[...parent.querySelectorAll(':scope>.ws-column,:scope>.ws-body-sample')].filter(e=>e.getClientRects().length).map(e=>({label:e.dataset.studioColumn||'center',...rect(e)}));
  const widgets=[...parent.querySelectorAll('.ws-widget')].filter(e=>e.getClientRects().length).map(e=>({label:e.dataset.studioWidget,...rect(e)}));
  const widgetCollisions=[];for(let i=0;i<widgets.length;i++)for (let j=i+1;j<widgets.length;j++)if(intersections(widgets[i],widgets[j]))widgetCollisions.push([widgets[i].label,widgets[j].label]);
  const colCollisions=[];for(let i=0;i<cols.length;i++)for(let j=i+1;j<cols.length;j++)if(intersections(cols[i],cols[j]))colCollisions.push([cols[i].label,cols[j].label]);
  return {size:innerWidth,select:{wrap:wr,select:sr,icon:ir,border:style.border,background:style.background,height:style.height,wrapBorder:wstyle.border,iconCollision:intersections(sr,ir),outside:sr.y<wr.y-1||sr.bottom>wr.bottom+1||sr.x<wr.x-1||sr.right>wr.right+1},collisions,widgetCollisions,colCollisions,widgets:widgets.length,measured:root.querySelectorAll('[data-native-measured=true]').length,ready:parent.dataset.studioLayerReady,bodyOverflow:document.documentElement.scrollWidth>innerWidth+1,center:cols.find(c=>c.label==='center')};
 });
 const layer=await page.locator('[data-studio-widget-layer]').elementHandle({timeout:2000}).catch(()=>null);
 if(layer&&await layer.evaluate(el=>getComputedStyle(el).visibility==='visible')){const frame=await layer.contentFrame(); if(frame){data.native=await frame.evaluate(()=>{
  const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height}};
  const slots=[...document.querySelectorAll('[data-studio-native-slot]')].filter(e=>getComputedStyle(e).visibility==='visible'&&e.getClientRects().length);
  return slots.map(slot=>{
    const wrapper=slot.querySelector('[data-design-widget]')||slot;
    const head=wrapper.matches('.m3-profile,.wc3-card,.m3-card,.wpc-card')?wrapper:wrapper.querySelector('.m3-profile,.wc3-card,.wpc-card')||wrapper.querySelector('.m3-card')||wrapper.querySelector('widget-layout')||(wrapper!==slot?wrapper:slot.firstElementChild);
    return {id:slot.dataset.studioNativeSlot,slot:rect(slot),card:head?rect(head):null,overflow:head?Math.round(rect(slot).bottom-rect(head).bottom):0};
  })
 })}}
 if(layer&&data.native){data.selection=await layer.evaluate(el=>{const origin=el.getBoundingClientRect(),scale=origin.width/parseFloat(el.style.width);return [...el.closest('.ws-page-grid').querySelectorAll('.ws-widget')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.studioWidget,column:e.closest('[data-studio-column]')?.dataset.studioColumn,top:(r.top-origin.top)/scale,bottom:(r.bottom-origin.top)/scale,left:(r.left-origin.left)/scale,right:(r.right-origin.left)/scale}})});}
 const native=data.native||[];data.nativeOverlaps=[];for(let i=0;i<native.length;i++)for(let j=i+1;j<native.length;j++){const a=native[i].slot,b=native[j].slot,dx=Math.min(a.right,b.right)-Math.max(a.left,b.left),dy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);if(dx>1&&dy>1)data.nativeOverlaps.push([native[i].id,native[j].id,Math.round(dy*100)/100]);}
 if(data.ready!=='true'){data.debug=await page.evaluate(()=>({frames:[...document.querySelectorAll('.ws-native-widget-layer')].map(e=>({src:e.src,style:e.getAttribute('style'),data:{...e.dataset}})),shells:[...document.querySelectorAll('.ws-card-visual .wsp-card[data-preview-widget][data-preview-render=ssr]')].map(e=>({id:e.dataset.previewWidget,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}))}));const layers=await page.locator('.ws-native-widget-layer').elementHandles();for(const handle of layers){const fr=await handle.contentFrame();if(fr)data.debug.slots=await fr.evaluate(()=>[...document.querySelectorAll('[data-studio-native-slot]')].map(e=>({id:e.dataset.studioNativeSlot,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,display:e.style.display,visibility:e.style.visibility,style:e.getAttribute('style'),primary:(()=>{const wrapper=e.querySelector('[data-design-widget]')||e;const card=wrapper.matches('.m3-profile,.wc3-card,.m3-card,.wpc-card')?wrapper:wrapper.querySelector('.m3-profile,.wc3-card,.wpc-card')||wrapper.querySelector('.m3-card')||wrapper.querySelector('widget-layout')||(wrapper!==e?wrapper:e.firstElementChild);const r=card?.getBoundingClientRect();return {class:card?.className,w:r?.width,h:r?.height,dx:r?.x-e.getBoundingClientRect().x,dy:r?.y-e.getBoundingClientRect().y};})()}))).catch(()=>[]);}}
 findings.push({label,...data});
 console.log(label,JSON.stringify(data));
}
try{
 await mkdir(out,{recursive:true});
 await page.goto(admin+'/appearance?tab=widgets');await page.locator('.ws-studio').waitFor();
 for(const viewport of (process.env.LAYOUT_AUDIT_WIDTH?[{width:Number(process.env.LAYOUT_AUDIT_WIDTH),height:844}]:[{width:1600,height:1000},{width:390,height:844}])){
   await page.setViewportSize(viewport);if(!process.env.LAYOUT_AUDIT_RESIZE){await page.reload();await page.locator('.ws-studio').waitFor();}
   for(const key of process.env.LAYOUT_AUDIT_SCOPE?[process.env.LAYOUT_AUDIT_SCOPE]:PAGE_SCOPE_LIST.map(x=>x.key)){
    await scope.selectOption(key);
    await page.locator('.ws-studio[data-public-preview-status=ready]').waitFor({timeout:20000}).catch(()=>{});
    const settled=()=>{const grid=document.querySelector('.ws-page-grid');return grid?.dataset.studioLayerReady==='true' && [...grid.querySelectorAll('.ws-widget')].filter(e=>e.getClientRects().length).length===grid.querySelectorAll('[data-native-measured=true]').length;};for(let attempt=0;attempt<3;attempt++){await page.waitForFunction(settled,{},{timeout:10000,polling:100}).catch(()=>{});await page.waitForTimeout(500);if(await page.evaluate(settled)){await page.waitForTimeout(300);if(await page.evaluate(settled))break;}}
    await inspect(viewport.width+'-'+key);
   }
 }
 await writeFile(new URL('card-boundary-metrics.json',out),JSON.stringify(findings,null,2));
 assert.deepEqual(mutations,[]);for(const f of findings){assert.equal(f.select.outside,false,f.label+' select outside');assert.equal(f.select.iconCollision,false,f.label+' select icon collision');assert.match(f.select.border,/^0px/,f.label+' double border');assert.deepEqual(f.collisions,[],f.label+' control overlap');assert.deepEqual(f.widgetCollisions,[],f.label+' widget overlap');assert.deepEqual(f.colCollisions,[],f.label+' column overlap');assert.deepEqual(f.nativeOverlaps,[],f.label+' native overlap');for(const n of f.native||[]){const selected=f.selection?.find(x=>x.id===n.id);assert.ok(selected,f.label+' '+n.id+' selection missing');for(const edge of ['top','bottom','left','right'])assert.ok(Math.abs(selected[edge]-n.slot[edge])<=1.5,f.label+' '+n.id+' selection '+edge+' differs');if(!['dash-browsers','dash-devices','dash-regions','dash-sources'].includes(n.id))assert.ok(Math.abs(n.overflow)<=1,f.label+' '+n.id+' selection extends beyond painted card: '+n.overflow);}
     for(const n of f.native||[]){const next=(f.native||[]).filter(b=>f.selection?.find(x=>x.id===b.id)?.column===f.selection?.find(x=>x.id===n.id)?.column&&b.slot.top>n.slot.top).sort((a,b)=>a.slot.top-b.slot.top)[0];if(next){const trailing=n.overflow>1?n.slot.bottom:n.card.bottom;const gap=next.card.top-trailing;const expected=f.size===390?14:16;assert.ok(Math.abs(gap-expected)<=1.5,f.label+' '+n.id+' to '+next.id+' visible gap '+gap);}}assert.equal(f.bodyOverflow,false,f.label+' body overflow');assert.equal(f.ready,'true',f.label+' layer ready');assert.equal(f.measured,f.widgets,f.label+' native measurements');}assert.deepEqual(leaks,[]);assert.equal(writes,0);
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}
