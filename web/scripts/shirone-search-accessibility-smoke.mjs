import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.SEARCH_FRONT||'http://127.0.0.1:13471';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',extraHTTPHeaders:{DNT:'1'}});
 const page=await context.newPage(),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(()=>{Object.defineProperty(HTMLMediaElement.prototype,'play',{value(){return Promise.reject(new DOMException('Playback blocked for audit','NotAllowedError'));}})});
 await context.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(!['GET','HEAD'].includes(req.method())){writes.push(req.method()+' '+u.pathname);return route.abort();}return u.origin===base&&req.resourceType()!=='media'&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?route.continue():route.abort();});
 await page.goto(base+'/?siteTheme=shirone');await page.locator('.top-app-bar__search-shell').waitFor();
 const shell=page.locator('.top-app-bar__search-shell'),trigger=shell.getByRole('button',{name:'搜索',exact:true}),input=page.locator('#search-input-desktop'),panel=page.locator('#search-panel');
 assert.equal(await trigger.count(),1,'desktop search must expose a semantic keyboard button');
 const before=await shell.boundingBox();assert.ok(Math.abs(before.width-40)<2&&Math.abs(before.height-40)<2,'collapsed search geometry changed');
 // Genuine keyboard traversal from a preceding control, not programmatic button click.
 await page.evaluate(()=>{const b=document.activeElement;if(b instanceof HTMLElement)b.blur();});
 let reached=false;for(let i=0;i<60;i++){await page.keyboard.press('Tab');if(await trigger.evaluate(e=>document.activeElement===e)){reached=true;break;}}
 assert.ok(reached,'Tab cannot reach search trigger');
 await page.keyboard.press('Enter');await input.waitFor({state:'visible'});await page.waitForFunction(()=>document.activeElement?.id==='search-input-desktop');assert.equal(await trigger.getAttribute('aria-expanded'),'true');
 await input.fill('VS Code 插件收藏');const result=panel.locator('a[href*="article-6"]');await result.waitFor({state:'visible',timeout:12000});
 await page.keyboard.press('Tab');assert.equal(await result.evaluate(e=>document.activeElement===e),true,'Tab cannot focus search result');
 await page.waitForTimeout(400);assert.equal(await result.isVisible(),true,'panel closed while keyboard is in results');
 await page.keyboard.press('Escape');await page.waitForTimeout(350);assert.equal(await trigger.getAttribute('aria-expanded'),'false');assert.equal(await trigger.evaluate(e=>document.activeElement===e),true,'Escape should return focus');
 await page.keyboard.press('Enter');await input.fill('zzzz_无匹配_20261226');await panel.getByText('未找到相关内容',{exact:true}).waitFor({state:'visible',timeout:12000});assert.equal(await panel.locator('a').count(),0);assert.equal(await panel.locator('[role=status]').count(),1);
 await input.fill('VS Code 插件收藏');await result.waitFor({state:'visible',timeout:12000});await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await page.waitForURL('**/posts/article-6/**',{timeout:12000});
 // Independent mobile context avoids desktop Swup navigation state.
 const mobileContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',extraHTTPHeaders:{DNT:'1'}});
 await mobileContext.addInitScript(()=>{Object.defineProperty(HTMLMediaElement.prototype,'play',{value(){return Promise.reject(new DOMException('Playback blocked for audit','NotAllowedError'));}})});
 await mobileContext.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(!['GET','HEAD'].includes(req.method())){writes.push(req.method()+' '+u.pathname);return route.abort();}return u.origin===base&&req.resourceType()!=='media'&&!/\.(mp3|wav|ogg|flac|m4a|mp4|webm)$/i.test(u.pathname)?route.continue():route.abort();});
 const phone=await mobileContext.newPage();phone.on('pageerror',e=>errors.push(e.message));await phone.goto(base+'/?siteTheme=shirone',{waitUntil:'domcontentloaded'});
 await phone.locator('#search-switch').click();const mobile=phone.locator('#search-panel input[type="search"]'),mobilePanel=phone.locator('#search-panel');await mobile.waitFor({state:'visible'});
 await mobile.fill('zzzz_无匹配_20261226');await mobilePanel.getByText('未找到相关内容',{exact:true}).waitFor({state:'visible',timeout:12000});
 assert.ok(await mobilePanel.locator('[role=status]').isVisible());await mobileContext.close(); assert.deepEqual(errors,[]);assert.ok(writes.every(x=>x.includes('/visit-analytics/collect')));console.log('PASS Shirone desktop Tab, Enter, search, empty result, keyboard result navigation and Escape; no real writes or media');
}finally{await browser.close();}