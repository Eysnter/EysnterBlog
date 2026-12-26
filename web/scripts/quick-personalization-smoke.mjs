import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const admin=process.env.QUICK_ADMIN_ORIGIN||'http://127.0.0.1:15173';
const requests=[],writes=[],errors=[];
const settings={theme:{siteTheme:'shirone',hue:121,defaultMode:'light',wallpaperMode:'none'},layout:{listMode:'list',pageWidthDual:96,pageWidthSingle:76,pageSize:8},island:{accent:'mint',paperPattern:'grid',wallpaperStyle:'none',listMode:'grid',pageSize:8,sidebarEnable:true,sidebarArrangement:'dual',pageWidthDual:1360},sidebar:{enable:true,arrangement:'dual',side:'left'}};
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:950},extraHTTPHeaders:{DNT:'1'}});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
const cors={'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST,OPTIONS,GET','Access-Control-Allow-Headers':'Content-Type'};
await context.route('**/*',async route=>{
 const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
 if(path.startsWith('/_appearance-preview')){
  if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(method==='POST'){
   const body=req.postDataJSON();requests.push(body);
   const isIsland=body.siteTheme==='island-journal';
   const content=isIsland?'<header class="ij-header-shell"><div class="ij-header-bar"><a class="ij-brand">海岛测试</a></div></header><div class="ij-stage"><main class="ij-col-main" id="swup-container"><article data-center-card="home-post-card"><h2>公开测试文章</h2></article></main></div>':'<header id="navbar"><a href="/">原版测试</a></header><main id="swup-container"><article class="m3-blog-postcard"><h2>公开测试文章</h2></article></main>';
   return route.fulfill({json:{html:'<html data-appearance-preview="true" data-appearance-preview-purpose="'+body.purpose+'" data-site-theme="'+body.siteTheme+'"><head></head><body>'+content+'</body></html>',path:'/',purpose:body.purpose},headers:cors});
  }
 }
 if(path.includes('/api/v1/')){
  let data={};if(path.endsWith('/auth/refresh'))data={access_token:'FIXTURE_AUTH'};
  else if(path.endsWith('/users/me'))data={id:17,username:'fixture',is_active:true,is_superuser:true};
  else if(path.endsWith('/site-config/appearance')){if(method==='PUT'){writes.push(path);return route.fulfill({status:405,json:{}})}data={settings};}
  else if(!['GET','HEAD','OPTIONS'].includes(method)){writes.push(method+' '+path);return route.fulfill({status:405,json:{}})}
  return route.fulfill({json:data,headers:cors});
 }
 if(url.origin===admin&&['GET','HEAD'].includes(method))return route.continue();
 return route.abort();
});
async function preview(){
 await page.locator('.qpe-board').getByRole('button',{name:'真实预览',exact:true}).click();
 await page.locator('iframe[data-appearance-live-frame]').waitFor();
 const req=requests.filter(r=>r.purpose==='live').at(-1);
 await page.getByRole('button',{name:'关闭实时预览',exact:true}).click();
 return req;
}
try{
 await page.goto(admin+'/appearance?tab=theme');await page.locator('.qpe[data-quick-theme="shirone"]').waitFor();
 const hue=page.locator('.qpe-board').getByRole('slider',{name:'主题色相'});await hue.focus();await hue.press('ArrowRight');assert.equal(await hue.inputValue(),'122');
 await page.locator('.qpe-theme-selector button').filter({hasText:'海岛手账'}).click();await page.locator('.qpe[data-quick-theme="island-journal"]').waitFor();
 assert.ok((await page.locator('.qpe-theme-selector button').filter({hasText:'Shirone 原版'}).innerText()).includes('访客默认'));
 await page.locator('.qpe-accent-list button').filter({hasText:'抹茶'}).click();
 const island=await preview();assert.equal(island.siteTheme,'island-journal');assert.equal(island.appearance.island.accent,'matcha');assert.equal(island.appearance.theme.hue,122);
 await page.locator('.qpe-shared summary').click();assert.ok(await page.getByText('访客明暗模式',{exact:true}).isVisible());
 await page.goto(admin+'/appearance?tab=layout&theme=island-journal');await page.locator('.qpe[data-quick-tab="layout"][data-quick-theme="island-journal"]').waitFor();
 const width=page.locator('.qpe-board').getByRole('slider',{name:'当前页面最大宽度'});assert.equal(await width.inputValue(),'1360');await width.focus();await width.press('ArrowRight');assert.equal(await width.inputValue(),'1380');
 await page.locator('.qpe-board [data-style-kind="island-post-list"][data-style-value="list-right"]').click();
 const layout=await preview();assert.equal(layout.appearance.island.listMode,'list-right');assert.equal(layout.appearance.island.pageWidthDual,1380);assert.equal(layout.appearance.layout.pageWidthDual,96);
 await page.getByRole('link',{name:'进入组件工作台'}).click();await page.locator('.ws-paper[data-site-theme="island-journal"]').waitFor();assert.equal(new URL(page.url()).searchParams.get('theme'),'island-journal');
 await page.setViewportSize({width:390,height:844});await page.goto(admin+'/appearance?tab=theme&theme=island-journal');await page.locator('.qpe[data-quick-theme="island-journal"]').waitFor();
 const sizes=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,board:document.querySelector('.qpe').getBoundingClientRect().width}));assert.ok(sizes.document<=sizes.viewport+2,JSON.stringify(sizes));
 assert.equal(writes.length,0);assert.equal(errors.length,0,errors.join('; '));
 console.log('PASS: theme choice preserves default, independent preview config, specific Studio route, 390px responsive, zero persistence');
 console.log(JSON.stringify({islandAccent:island.appearance.island.accent,shironeHue:island.appearance.theme.hue,islandWidth:layout.appearance.island.pageWidthDual,originalWidth:layout.appearance.layout.pageWidthDual,mobile:sizes,writes}));
}finally{await browser.close()}