import {join} from 'node:path';
import {tmpdir} from 'node:os';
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
try {
 await page.goto(admin+'/appearance?tab=widgets');
 await page.locator('.ws-studio').waitFor({state:'visible',timeout:8000}).catch(async e=>{console.log('page',page.url(),(await page.locator('body').innerText()).slice(0,1200),errors);throw e});
 await wait(async()=>await page.locator('[data-studio-widget="island-clock"]').count()===1,'fixture rendered');
 const style=async(sel,prop)=>page.locator(sel).first().evaluate((e,k)=>getComputedStyle(e).getPropertyValue(k),prop);
 await page.evaluate(()=>document.documentElement.removeAttribute('data-admin-style'));
 const old=await style('.ws-viewport','background-image');const logical=await page.locator('.ws-paper').getAttribute('data-logical-width');
 await page.evaluate(()=>document.documentElement.setAttribute('data-admin-style','paper-island'));
 assert.match(await style('.ws-viewport','background-image'),/linear-gradient/,'Paper Island has graph paper work surface');
 assert.notEqual(await style('.ws-viewport','background-image'),old,'old visual style remains independent');
 assert.equal(await style('.ws-command','--pi-workbench'),'1');assert.equal(await page.locator('.ws-paper').getAttribute('data-logical-width'),logical);
 if(process.env.PAPER_ISLAND_SNAPSHOTS){await page.waitForTimeout(600);await page.screenshot({path:join(tmpdir(),'paper-island-canvas.png')});}
 await page.getByRole('button',{name:'组件库',exact:true}).click();
 await page.locator('.ws-library').waitFor({state:'visible'});if(process.env.PAPER_ISLAND_SNAPSHOTS){await page.waitForTimeout(600);await page.screenshot({path:join(tmpdir(),'paper-island-library.png')});}
 await page.getByRole('searchbox',{name:'搜索可用组件'}).fill('岛屿时刻');
 await page.getByRole('button',{name:'定位：岛屿时刻',exact:true}).click();
 await widget().click();await page.locator('.ws-inspector').waitFor({state:'visible'});
 await selectedStyle('flip').click();await waitStyle('flip');console.log('real native clock style PASS');if(process.env.PAPER_ISLAND_SNAPSHOTS){await page.waitForTimeout(600);await page.screenshot({path:join(tmpdir(),'paper-island-inspector.png')});}
 assert.ok((await page.locator('.ws-inspector').boundingBox()).width>150);
 await close();
 await move(widget(),side('left').locator('[data-studio-widget="profile"]'));await wait(async()=>await side('left').locator('[data-studio-widget="island-clock"]') .count()===1,'paper native drag');
 await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await wait(async()=>await page.evaluate(()=>!!document.fullscreenElement),'real fullscreen');assert.ok((await viewport.boundingBox()).height>500);await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();await wait(async()=>await page.evaluate(()=>!document.fullscreenElement),'exit fullscreen');
 await page.getByRole('button',{name:'Shirone',exact:true}).click();await wait(async()=>await page.locator('.ws-paper[data-site-theme=shirone]').count()===1,'Shirone preserved');assert.equal(await widget().count(),0);await page.getByRole('button',{name:'海岛手账',exact:true}).click();await waitStyle('flip');
 await page.locator('.pwm-mode-toggle button').nth(1).click();
 await page.locator('.pwm-board').waitFor({state:'visible'});
 assert.equal(await style('.pwm-board','--pi-workbench'),'1');if(process.env.PAPER_ISLAND_SNAPSHOTS){await page.waitForTimeout(600);await page.screenshot({path:join(tmpdir(),'paper-island-list.png')});}
 const bodyOverflow=async()=>page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);
 assert.equal(await bodyOverflow(),false);
 await page.setViewportSize({width:390,height:844});
 await page.waitForTimeout(400);assert.equal(await bodyOverflow(),false,'mobile list avoids horizontal overflow');
 await page.locator('.pwm-mode-toggle button').nth(0).click();
 await page.locator('.ws-viewport').waitFor({state:'visible'});
 assert.equal(await bodyOverflow(),false,'mobile workbench avoids horizontal overflow');
 await page.evaluate(()=>document.documentElement.removeAttribute('data-admin-style'));
 assert.equal(await style('.ws-viewport','background-image'),old,'legacy style restored');
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log('PASS Paper Island workbench scope, actual library/inspector/list, mobile, legacy isolation');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}