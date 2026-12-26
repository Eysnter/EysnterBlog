import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const origin='http://127.0.0.1:15173';
const browser=await chromium.launch({channel:'chrome',headless:true});const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
let state={layoutMode:'cozy',bgMode:'default',cozyPalette:'peach',cozyNavStyle:'notebook'}, writes=[], errors=[], defaultBgRequests=[];
await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url()),p=u.pathname,m=req.method();
 if(u.origin!==origin) return route.abort();
 if(p.endsWith('/images/bg.jpg'))defaultBgRequests.push(p);
 if(!p.includes('/api/v1/'))return m==='GET'?route.continue():route.abort();
 if(p.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'paper-island-fixture'}});
 if(m==='PUT'&&p.endsWith('/site-config/admin-ui')){const patch=req.postDataJSON().patch;assert.deepEqual(Object.keys(patch),['layoutMode']);state={...state,...patch};writes.push(state.layoutMode);return route.fulfill({json:{adminUi:state}})}
 if(m!=='GET')return route.fulfill({status:405,json:{}});
 if(p.endsWith('/users/me'))return route.fulfill({json:{id:17,username:'fixture',is_superuser:true,is_active:true}});
 if(p.endsWith('/site-config/appearance'))return route.fulfill({json:{settings:{adminUi:state}}});
 if(p.endsWith('/site-config/public'))return route.fulfill({json:{site_name:'Eysnter Blog',appearance_settings:{adminUi:state}}});
 if(p.endsWith('/md-files/'))return route.fulfill({json:{total:0,files:[]}});
 if(p.endsWith('/diaries/'))return route.fulfill({json:{total:0,diaries:[]}});
 if(p.endsWith('/links/'))return route.fulfill({json:[]});
 return route.fulfill({json:{}});
});
const page=await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));
try{
 await page.goto(origin+'/admin-style',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/纸岛工作室/}).click({timeout:25000});
 await page.locator('html[data-admin-style="paper-island"]').waitFor();
 await page.locator('.paper-island-shell').waitFor();
 await page.waitForFunction(()=>document.querySelector('.paper-style-choice[aria-pressed="true"]')?.textContent.includes('纸岛'));
 assert.equal(state.layoutMode,'paper-island');
 assert.equal(await page.locator('.paper-sidebar .paper-pin').count(),2);
 const bg=await page.evaluate(()=>getComputedStyle(document.body,'::before').backgroundImage);
 assert.equal(bg,'none');assert.deepEqual(defaultBgRequests,[]);
 await page.screenshot({path:'.local/paper-island-settings.png'});
 await page.getByRole('link',{name:'Eysnter Blog PAPER ISLAND / 纸岛工作室'}).click();
 await page.locator('.cozy-desk-page').waitFor();
 await page.screenshot({path:'.local/paper-island-dashboard.png'});
 await page.getByRole('button',{name:'切换浅色深色模式'}).click();await page.locator('html[data-theme="dark"]').waitFor();
 await page.screenshot({path:'.local/paper-island-dashboard-dark.png'});
 await page.getByRole('button',{name:'收起侧栏'}).click();await page.locator('.paper-shell--collapsed').waitFor();
 await page.getByRole('button',{name:'展开侧栏'}).click();assert.equal(await page.locator('.paper-shell--collapsed').count(),0);
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'打开导航',exact:true}).click();await page.locator('.paper-shell--mobile-open .paper-sidebar').waitFor();await page.screenshot({path:'.local/paper-island-mobile-menu.png'});await page.getByRole('button',{name:'关闭导航',exact:true}).first().click();
 const scroll=await page.evaluate(()=>({w:document.documentElement.scrollWidth,viewport:innerWidth}));assert.ok(scroll.w<=scroll.viewport,JSON.stringify(scroll));
 await page.setViewportSize({width:1440,height:900});
 await page.goto(origin+'/admin-style',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/Cozy Studio/}).click();await page.locator('.cozy-shell').waitFor();
 assert.equal(state.layoutMode,'cozy');assert.deepEqual(writes,['paper-island','cozy']);
 assert.deepEqual(errors,[]);console.log('PASS actual selectable Paper Island and Cozy, cached persist/reload, no wallpaper fetch, dashboard, dark, collapse, mobile, no real mutations');
}finally{await ctx.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
