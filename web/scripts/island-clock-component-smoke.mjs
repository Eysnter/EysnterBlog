import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const front='http://127.0.0.1:13471',candidate=process.env.ISLAND_CLOCK_FRONT||front,admin='http://127.0.0.1:15173';
const item=(id,clockStyle)=>({id,slot:'top',...(clockStyle?{clockStyle}:{})});
const settings={theme:{siteTheme:'island-journal',defaultMode:'light'},island:{showHudClock:true,clockStyle:'analog',sidebarEnable:true,sidebarArrangement:'dual',collapseEmptySidebars:false},pageWidgets:{home:{left:[item('profile')],right:[item('tags')]}},islandPageWidgets:{home:{left:[item('profile')],right:[item('stats')]}}};
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1700,height:1000},reducedMotion:'reduce'});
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
 if(!path.includes('/api/v1/'))return method==='GET'?route.continue():route.abort();
 if(path.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'clock-component-test-only'}});
 if(method!=='GET'){writes.push(method+' '+path);return route.fulfill({status:405,json:{}});}
 return route.fulfill({json:path.endsWith('/users/me')?{id:17,username:'fixture',is_superuser:true,is_active:true}:path.endsWith('/site-config/appearance')?{settings}:{}});
});
async function direct(scope,{layout,style='analog',enabled=true,theme='island-journal'}={}){
 const appearance={theme:{siteTheme:theme},island:{showHudClock:enabled,clockStyle:style,sidebarEnable:true,sidebarArrangement:'dual'},islandPageWidgets:{[scope]:layout??{left:[item('profile')],right:[item('stats')]}},pageWidgets:{[scope]:layout??{left:[item('profile')],right:[item('stats')]}}};
 const res=await fetch(candidate+'/_appearance-preview/',{method:'POST',headers:{'Content-Type':'application/json',Origin:admin},body:JSON.stringify({page:scope,purpose:'design',siteTheme:theme,mode:'light',viewport:'desktop',appearance})});
 assert.equal(res.status,200);return (await res.json()).html;
}
function clockCount(html){return (html.match(/data-island-widget="island-clock"/g)||[]).length}
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
const wait=async (fn,msg,timeout=20000)=>{let result;const until=Date.now()+timeout;while(Date.now()<until){try{result=await fn();if(result)return result;}catch{}await page.waitForTimeout(150)}throw Error(msg+' '+JSON.stringify(result))};
const side=(col)=>page.locator('[data-studio-column="'+col+'"]');
const widget=()=>page.locator('[data-studio-widget="island-clock"]');
const native=()=>page.locator('iframe[data-studio-widget-layer]').first().contentFrame().locator('[data-island-widget="island-clock"] [data-island-clock-style]');
const waitStyle=style=>wait(async()=>await native().getAttribute('data-island-clock-style',{timeout:1500})===style,'actual native clock style '+style);
const last=(scope='home')=>posted.filter(x=>x.page===scope).at(-1)?.appearance.islandPageWidgets[scope];
const declared=(scope='home')=>{const l=last(scope);return l?[...l.left,...l.right].find(x=>x.id==='island-clock'):null};
const selectedStyle=style=>page.locator('[data-island-clock-style-choice="'+style+'"]');
const close=async()=>{const b=page.getByRole('button',{name:'关闭属性',exact:true});if(await b.isVisible())await b.click();};
const viewport=page.locator('.ws-viewport');
const point=async (el,ratio=.25)=>{const r=await el.boundingBox(),v=await viewport.boundingBox();assert.ok(r&&v);return {x:Math.max(v.x+8,Math.min(r.x+r.width/2,v.x+v.width-8)),y:Math.max(v.y+8,Math.min(r.y+r.height*ratio,v.y+v.height-8))}};
const move=async (source,target)=>{await source.scrollIntoViewIfNeeded();const a=await point(source);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(a.x+12,a.y+8,{steps:5});await wait(async()=>await viewport.getAttribute('data-pointer-dragging')==='true','clock ordinary pointer drag',5000);const b=await point(target,.1);await page.mouse.move(b.x,b.y,{steps:10});await page.waitForTimeout(150);await page.mouse.up()};
try{
 for(const style of ['digital','analog','flip','lcd']){
  const old=await direct('home',{style});assert.equal(clockCount(old),1);assert.ok(old.includes('data-island-clock-style="'+style+'"'));assert.ok(old.includes('data-design-widget="island-clock"'));
 }
 const off=await direct('home',{enabled:false});assert.equal(clockCount(off),0);
 const removed=await direct('home',{layout:{left:[item('profile')],right:[item('stats')],clockPlacementVersion:1}});assert.equal(clockCount(removed),0);
 const lhs=await direct('home',{layout:{left:[item('island-clock','digital')],right:[item('stats')],clockPlacementVersion:1}});assert.equal(clockCount(lhs),1);assert.ok(lhs.includes('data-island-clock-style="digital"'));assert.ok(lhs.indexOf('data-island-widget="island-clock"')<lhs.indexOf('id="swup-container"'));
 const rhs=await direct('friends',{layout:{left:[item('friend-stats')],right:[item('island-clock','lcd')],clockPlacementVersion:1}});assert.equal(clockCount(rhs),1);assert.ok(rhs.includes('data-island-clock-style="lcd"'));assert.ok(rhs.indexOf('data-island-widget="island-clock"')>rhs.indexOf('id="swup-container"'));
 const other=await direct('home',{theme:'shirone',layout:{left:[item('island-clock','lcd')],right:[],clockPlacementVersion:1}});assert.equal(clockCount(other),0);assert.doesNotMatch(other,/data-design-widget="island-clock"/);
 console.log('SSR legacy variants, explicit removal, left/right, page independent, Shirone exclusion PASS');
 await page.goto(admin+'/appearance?tab=widgets');
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');
 await wait(async()=>await side('right').locator('[data-studio-widget="island-clock"]').count()===1,'legacy clock materialized in workbench');
 assert.equal(await page.locator('[data-studio-island-clock]').count(),0);assert.equal(await page.getByRole('button',{name:'海岛外观',exact:true}).count(),0);
 await waitStyle('analog');
 await widget().click();await selectedStyle('lcd').click();await waitStyle('lcd');assert.equal(declared()?.clockStyle,'lcd');
 await page.getByRole('button',{name:'恢复钟表默认样式',exact:true}).click();await waitStyle('digital');
 await close();
 await move(widget(),side('left').locator('[data-studio-widget="profile"]'));
 await wait(async()=>await side('left').locator('[data-studio-widget="island-clock"]').count()===1,'clock ordinary cross column drag');console.log('ordinary right to left drag PASS');
 await widget().click();await page.getByRole('button',{name:'移除组件',exact:true}).click();
 await wait(async()=>await widget().count()===0,'ordinary remove clock');
 console.log('after removal projected snapshot',JSON.stringify(last()));
 await close();
 await move(side('left').locator('[data-studio-widget="profile"]'),side('right').locator('[data-studio-widget="stats"]'));
 assert.equal(await widget().count(),0);console.log('clock removed, moving other card did not revive');
 await page.getByRole('button',{name:'组件库',exact:true}).click();
 await page.getByRole('combobox',{name:'添加到栏位'}).selectOption('left');
 await page.getByRole('searchbox',{name:'搜索可用组件'}).fill('岛屿时刻');
 await page.getByRole('button',{name:'添加：岛屿时刻',exact:true}).click();
 await wait(async()=>await side('left').locator('[data-studio-widget="island-clock"]').count()===1,'add normal clock from library');
 await waitStyle('digital');
 const libClose=page.getByRole('button',{name:'关闭组件库',exact:true});if(await libClose.isVisible())await libClose.click();
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('friends');
 await waitStyle('analog');await widget().click();await selectedStyle('flip').click();await waitStyle('flip');await close();
 await page.getByRole('combobox',{name:'页面组件作用域'}).selectOption('home');await waitStyle('digital');
 await page.getByRole('button',{name:'Shirone',exact:true}).click();
 await page.getByRole('button',{name:'组件库',exact:true}).click();
 await page.getByRole('searchbox',{name:'搜索可用组件'}).fill('岛屿时刻');
 assert.equal(await page.locator('[data-library-widget="island-clock"],[data-unavailable-widget="island-clock"],[data-studio-widget="island-clock"]').count(),0);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log('PASS actual workbench regular clock add/remove/style reset, cross-column drag, no revival, other-theme exclusion, page-independent style, no writes');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
