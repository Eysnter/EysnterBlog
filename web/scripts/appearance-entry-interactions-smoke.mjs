import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const admin=process.env.QUICK_ADMIN_ORIGIN||'http://127.0.0.1:15173';
const requests=[],writes=[],writesOther=[],errors=[];
let reads=0,failPreview=false,failNextSave=false,delaySave=0,settings={theme:{siteTheme:'shirone',hue:121,defaultMode:'light',wallpaperMode:'none'},banner:{desktopImages:['/images/fixture-shared-wallpaper.png']},layout:{listMode:'list',pageWidthDual:96,pageWidthSingle:76,pageSize:8},island:{accent:'mint',paperPattern:'grid',wallpaperStyle:'none',listMode:'grid',pageSize:8,sidebarEnable:true,sidebarArrangement:'dual',pageWidthDual:1360,articleMaxWidth:780},sidebar:{enable:true,arrangement:'dual',side:'left'}};
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:950},extraHTTPHeaders:{DNT:'1'}});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.dismiss());
const cors={'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST,OPTIONS,GET,PUT','Access-Control-Allow-Headers':'Content-Type,Authorization'};
await context.route('**/*',async route=>{
 const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
 if(path.startsWith('/_appearance-preview')){
  if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(method==='POST'){
   const body=req.postDataJSON();requests.push(body);
   if(failPreview)return route.fulfill({status:503,json:{error:'fixture unavailable'},headers:cors});
   const isIsland=body.siteTheme==='island-journal';
   const content=isIsland?'<header class="ij-header-shell"><div class="ij-header-bar"><a class="ij-brand">海岛测试</a></div></header><div class="ij-stage"><main class="ij-col-main" id="swup-container"><article data-center-card="home-post-card"><h2>公开测试文章</h2></article></main></div>':'<header id="navbar"><a href="/">原版测试</a></header><main id="swup-container"><article class="m3-blog-postcard"><h2>公开测试文章</h2></article></main>';
   return route.fulfill({json:{html:'<html data-appearance-preview="true" data-appearance-preview-purpose="'+body.purpose+'" data-site-theme="'+body.siteTheme+'"><head></head><body>'+content+'</body></html>',path:'/',purpose:body.purpose},headers:cors});
  }
 }
 if(path.includes('/api/v1/')){
  let data={};if(path.endsWith('/auth/refresh'))data={access_token:'FIXTURE_AUTH'};
  else if(path.endsWith('/users/me'))data={id:17,username:'fixture',is_active:true,is_superuser:true};
  else if(path.endsWith('/site-config/appearance')){
   if(method==='GET')reads++;
   if(method==='PUT'){const body=req.postDataJSON();writes.push(body);if(delaySave)await new Promise(r=>setTimeout(r,delaySave));if(failNextSave){failNextSave=false;return route.fulfill({status:500,json:{detail:'fixture failure'},headers:cors})}assert.equal(body.preserve_admin_ui,true);settings={...body.settings,adminUi:settings.adminUi};}
   data={settings};
  }
  else if(!['GET','HEAD','OPTIONS'].includes(method)){writesOther.push(method+' '+path);return route.fulfill({status:405,json:{},headers:cors})}
  return route.fulfill({json:data,headers:cors});
 }
 if(url.origin===admin&&['GET','HEAD'].includes(method))return route.continue();
 return route.abort();
});
const board=()=>page.locator('.qpe-board'),themeChoice=theme=>page.locator('.qpe-theme-selector button').filter({hasText:theme==='shirone'?'Shirone 原版':'海岛手账'});
const header=()=>page.locator('.appearance-page .wc-page-header'),save=()=>header().getByRole('button',{name:'保存配置',exact:true});
const dirty=()=>page.locator('.wc-floating-savebar-text');
async function until(fn,message,ms=10000){const end=Date.now()+ms;while(Date.now()<end){try{if(await fn())return}catch{}await page.waitForTimeout(80)}throw Error(message)}
async function preview(){await board().getByRole('button',{name:'真实预览',exact:true}).click();await page.locator('iframe[data-appearance-live-frame]').waitFor();return requests.filter(r=>r.purpose==='live').at(-1)}
async function closePreview(){await page.getByRole('button',{name:'关闭实时预览',exact:true}).click()}
try{
 await page.goto(admin+'/appearance?tab=theme');await page.locator('.qpe[data-quick-theme="shirone"]').waitFor();
 const hue=board().getByRole('slider',{name:'主题色相'});await hue.focus();await hue.press('ArrowRight');assert.equal(await hue.inputValue(),'122');
 await dirty().waitFor();await themeChoice('island').click();await page.locator('.qpe[data-quick-theme="island-journal"]').waitFor();
 await page.locator('.qpe-accent-list button').filter({hasText:'抹茶'}).click();
 const pv=await preview();assert.equal(pv.siteTheme,'island-journal');assert.equal(pv.appearance.island.accent,'matcha');assert.equal(pv.appearance.theme.hue,122);
 const before=requests.length;
 await themeChoice('shirone').click();await page.locator('.qpe[data-quick-theme="shirone"]').waitFor();
 await page.waitForTimeout(550);
 const stillOpen=await page.locator('.alp-panel').count();
 console.log('preview after editing-theme switch',stillOpen,requests.length-before);
 // Probe must report closure as a reproducible issue, and after fix require live theme sync.
 assert.equal(stillOpen,1,'editing-theme switch closes the live preview');
 await until(()=>requests.findLast(r=>r.purpose==='live')?.siteTheme==='shirone','preview did not sync to selected theme');
 await closePreview();
 // Failure/retry should be one bounded request, retaining draft values.
 failPreview=true;await board().getByRole('button',{name:'真实预览',exact:true}).click();await page.locator('.alp-error').waitFor();assert.equal(await page.locator('iframe[data-appearance-live-frame]').count(),0);
 const requestCount=requests.length;failPreview=false;await page.locator('.alp-error').getByRole('button',{name:'重试'}).click();await page.locator('iframe[data-appearance-live-frame]').waitFor();assert.equal(requests.length,requestCount+1);await closePreview();
 // Switch actual tabs, do not reload and lose the shared draft.
 await page.locator('a[href="/appearance?tab=layout"]').first().click();await page.locator('.qpe[data-quick-tab="layout"]').waitFor();await themeChoice('island').click();
 const width=board().getByRole('slider',{name:'当前页面最大宽度'});await width.focus();await width.press('ArrowRight');assert.equal(await width.inputValue(),'1380');
 await header().getByRole('button',{name:'恢复本板块默认'}).click();const reset=page.getByRole('dialog',{name:'恢复板块默认设置？'});await reset.waitFor();await reset.getByRole('button',{name:'取消',exact:true}).click();assert.equal(await width.inputValue(),'1380');
 await header().getByRole('button',{name:'恢复本板块默认'}).click();await reset.getByRole('button',{name:'恢复默认',exact:true}).click();await until(async()=>await width.inputValue()==='1360','reset width');
 const afterReset=await preview();assert.equal(afterReset.appearance.island.accent,'matcha');assert.equal(afterReset.appearance.theme.hue,122);assert.equal(afterReset.appearance.layout.pageWidthDual,96);assert.equal(afterReset.appearance.banner.desktopImages[0],'/images/fixture-shared-wallpaper.png');await closePreview();
 // A concurrently changed admin UI must not trigger a front-end draft conflict or be overwritten.
 settings.adminUi={preset:'paper-island',sentinel:'admin-only-concurrent-update'};
 // Double submit is single write; failed save retains dirty and is retryable.
 failNextSave=true;const readsBefore=reads;await save().click();await until(()=>writes.length===1,'failed PUT not attempted');await until(()=>save().isEnabled(),'save stuck after failure');await dirty().waitFor();
 delaySave=600;await save().evaluate(b=>{b.click();b.click()});await until(()=>writes.length>=2,'retry save not attempted');assert.ok(await page.locator('.wc-floating-savebar-actions').getByRole('button',{name:'放弃',exact:true}).isDisabled(),'discard must be disabled while save is pending');await until(async()=>!(await dirty().count()),'retry did not clear dirty');
 assert.equal(writes.length,2);assert.equal(reads-readsBefore,2);assert.equal(settings.adminUi.sentinel,'admin-only-concurrent-update');assert.equal(settings.theme.hue,122);assert.equal(settings.island.accent,'matcha');assert.equal(settings.island.pageWidthDual,1360);assert.equal(settings.banner.desktopImages[0],'/images/fixture-shared-wallpaper.png');
 // Unsaved navigation, cancellation, and explicit discard.
 await width.focus();await width.press('ArrowRight');await dirty().waitFor();
 await page.locator('a[href="/dashboard"]').first().click();const leave=page.getByRole('dialog',{name:'离开外观编辑器？'});await leave.waitFor();await leave.getByRole('button',{name:'继续编辑'}).click();assert.equal(await width.inputValue(),'1380');
 const discard=page.locator('.wc-floating-savebar-actions').getByRole('button',{name:'放弃',exact:true});await discard.click();const d=page.getByRole('dialog',{name:'放弃未保存的修改？'});await d.waitFor();await d.getByRole('button',{name:'继续编辑'}).click();assert.equal(await width.inputValue(),'1380');await discard.click();await d.getByRole('button',{name:'放弃修改',exact:true}).click();await until(async()=>await width.inputValue()==='1360','discard width');
 // Advanced page must keep the existing saved theme, usable on mobile.
 await page.locator('a[href="/appearance?tab=manage"]').first().click();await page.locator('.appearance-page').waitFor();
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(180);
 const bounds=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));assert.ok(bounds.document<=bounds.viewport+2,JSON.stringify(bounds));
 assert.equal(writes.length,2);assert.equal(writesOther.length,0);assert.equal(errors.length,0,errors.join(';'));
 console.log('PASS theme preview continuity and retry, shared draft and scoped reset, failure retry and duplicate-save protection, leave/cancel/discard, advanced mobile bounds',JSON.stringify({writes:writes.length,reads,requests:requests.length,bounds}));
}finally{await browser.close()}