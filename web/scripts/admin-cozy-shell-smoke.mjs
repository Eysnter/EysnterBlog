import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.ADMIN_COZY_URL||'http://127.0.0.1:15173';
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],writes=[];
const cfg={id:1,site_name:'Eysnter Blog',site_signature:'示例站点签名',site_announcement:'仅隔离验收，不写入真实数据库',site_icon:'/images/default-profile.png?fixture=icon',profile_image:'/images/default-profile.png',is_active:true,created_at:'2026-12-20T01:00:00Z',updated_at:'2026-12-25T01:00:00Z',appearance_settings:{adminUi:{layoutMode:'classic',cozyPalette:'peach'},admin:{brandName:'Eysnter'}}};
async function context(viewport,mobile=false){
 const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile});
 await ctx.addInitScript(()=>{localStorage.setItem('eysnter-admin-ui-style-v1',JSON.stringify({layoutMode:'classic',cozyPalette:'peach'}));});
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname.replace(/\/$/,'');
  if(u.origin!==base)return route.abort();
  if(!path.startsWith('/api/'))return route.continue();
  if(path.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'isolated-cozy-fixture'}});
  if(!['GET','HEAD','OPTIONS'].includes(req.method())){writes.push(req.method()+' '+path);return route.fulfill({status:405,json:{detail:'Fixture denies writes'}})}
  let data={};
  if(path.endsWith('/users/me'))data={id:17,username:'Eysnter',email:'fixture@example.invalid',is_superuser:true,is_active:true};
  else if(path.endsWith('/site-config/public')||path.endsWith('/site-config/active'))data=cfg;
  else if(path.endsWith('/site-config/appearance'))data={settings:cfg.appearance_settings};
  else if(path.endsWith('/md-files'))data={total:0,files:[]};
  else if(path.endsWith('/diaries'))data={total:0,diaries:[]};
  else if(path.endsWith('/links'))data=[];
  else if(path.endsWith('/visit-analytics/summary'))data={enabled:false,trend:[]};
  else if(path.endsWith('/links/applications'))data=[];
  else if(path.endsWith('/comments'))data={counts:{total:0,pending:0}};
  return route.fulfill({json:data});
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));return {ctx,page};
}
async function clickMenu(page){
 await page.locator('.cozy-profile-chip').click();
 const menu=page.locator('.cozy-user-bubble');await menu.waitFor({state:'visible'});
 await menu.locator('.cozy-bubble-link').first().waitFor({state:'visible'});
 const hits=await menu.locator('.cozy-bubble-link').evaluateAll(els=>els.map(el=>{const b=el.getBoundingClientRect();const target=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {text:el.textContent.trim(),hit:el.contains(target)};}));
 assert.ok(hits.every(x=>x.hit),JSON.stringify(hits));
 assert.equal(await menu.locator('.cozy-bubble-link').count(),3);
 return hits;
}
try{
 const {ctx,page}=await context({width:1600,height:700});
 try{
  await page.goto(base+'/site-config');await page.getByText('图片设置',{exact:true}).waitFor({timeout:15000});
  await page.waitForFunction(()=>document.documentElement.dataset.adminMode==='cozy');
  await page.waitForFunction(()=>document.querySelector('.cozy-profile-chip__img')?.getAttribute('src')==='/images/default-profile.png');
  assert.equal(await page.locator('.sidebar-glass').count(),0);
  const boxes=await page.locator('.site-config-page > section.wc-card').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
  assert.equal(boxes.length,4);assert.ok(Math.abs(boxes[0].y-boxes[1].y)<4&&boxes[1].x>boxes[0].x);
  const buttonSizes=await page.locator('.sc-image-controls > .wc-btn').evaluateAll(els=>els.map(el=>({w:el.getBoundingClientRect().width,container:el.parentElement.getBoundingClientRect().width})));
  assert.ok(buttonSizes.every(v=>v.w<190&&v.w<v.container),JSON.stringify(buttonSizes));
  const hits=await clickMenu(page);
  await page.keyboard.press('Escape');assert.equal(await page.locator('.cozy-user-bubble').count(),0);
  const scroll=await page.locator('.cozy-main').evaluate(el=>{el.scrollTop=el.scrollHeight;const header=document.querySelector('.cozy-header-frame').getBoundingClientRect();const main=el.getBoundingClientRect();return {scrollTop:el.scrollTop,headBottom:header.bottom,mainTop:main.top}});
  assert.ok(scroll.headBottom<=scroll.mainTop+1,JSON.stringify(scroll));
  await page.locator('.cozy-main').evaluate(el=>el.scrollTop=0);
  await page.screenshot({path:'../.local/cozy-site-config-desktop-20261225.png'});
  await page.getByRole('button',{name:'编辑配置',exact:true}).click();
  assert.ok(await page.getByPlaceholder('头像URL或上传文件').isVisible());
  await page.getByRole('button',{name:'取消',exact:true}).click();
  await page.goto(base+'/admin-style');await page.getByText('Cozy 手账工作台',{exact:false}).first().waitFor();
  assert.equal(await page.getByText(/经典纯色版|快捷悬浮球位置|默认展开侧边栏/).count(),0);
  await page.goto(base+'/dashboard');await page.locator('.cozy-profile-chip').waitFor();
  await page.getByRole('button',{name:/趋势/}).first().click();
  await page.getByRole('button',{name:'近 7 天',exact:true}).click();
  assert.ok(await page.getByText('近 7 天访问趋势',{exact:true}).isVisible());
  console.log('Desktop: two-column layout, compact upload actions, avatar, all popover items clickable, legacy migrated, 7/30 range passed',JSON.stringify({boxes,buttonSizes,scroll,hits}));
 }finally{await ctx.close()}
 const {ctx:mctx,page:mobile}=await context({width:390,height:844},true);
 try{
  await mobile.goto(base+'/site-config');await mobile.getByText('图片设置',{exact:true}).waitFor({timeout:15000});
  const measure=await mobile.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,header:document.querySelector('.cozy-topbar').getBoundingClientRect().width}));
  assert.ok(measure.scroll<=measure.width+2,JSON.stringify(measure));
  await clickMenu(mobile);await mobile.keyboard.press('Escape');
  await mobile.locator('.cozy-main').evaluate(el=>el.scrollTop=el.scrollHeight);
  await mobile.screenshot({path:'../.local/cozy-site-config-mobile-20261225.png'});
  await mobile.getByRole('button',{name:'切换导航菜单'}).click();
  await mobile.locator('.cozy-mobile-drawer').waitFor();
  assert.ok((await mobile.locator('.cozy-mobile-link').count())>=29);
  await mobile.locator('.cozy-mobile-link[href="/md-files"]').click();
  await mobile.waitForURL('**/md-files');
  await mobile.locator('.cozy-mobile-drawer').waitFor({state:'hidden'});
  console.log('Mobile: no overflow, popover, scrolling, menu route passed',JSON.stringify(measure));
 }finally{await mctx.close()}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log('No mutations or runtime errors.');
}finally{await browser.close();}
