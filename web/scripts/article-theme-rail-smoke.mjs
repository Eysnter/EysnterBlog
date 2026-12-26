
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {fillSource,readSource,sourceHeadingY} from './article-source-driver.mjs';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471';
const fixture={site_name:'测试站',appearance_settings:{adminUi:{layoutMode:'paper-island',defaultTheme:'light'},theme:{siteTheme:'island-journal',defaultMode:'light',hue:330},article:{tocStyle:'tree',tocDefaultExpand:'all',tocShowToolbar:true,licenseEnable:true}}};
const body='# 项目简介\n\n文章预览私密夹具 9fa3e. <span style="color:#d23e71">自定义色</span>\n\n## 需求与目标\n\n| 技术 | 用途 |\n| --- | --- |\n| Astro | 构建 |\n\n## 技术选型\n\n'+('长段落，便于测试滚动与目录位置。\n\n'.repeat(28))+'## 测试与成果\n\n完成。';
const tests=[],requests=[],errors=[];
const proof=new URL('../../.local/article-theme-rail-test/',import.meta.url);await mkdir(proof,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const poll=async(fn,label,ms=30000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last}catch(e){last=e.message}await new Promise(r=>setTimeout(r,150))}throw Error(label+': '+JSON.stringify(last))};
const fixtureRoute=async route=>{
 const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/\/$/,'')||'/',m=req.method();
 if(u.origin===front){
   if(p==='/_appearance-preview'&&m==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
   if(p==='/_appearance-preview'&&m==='POST'){
      const h=await req.allHeaders(),payload=req.postDataJSON();assert.equal(h.cookie,undefined);assert.equal(h.authorization,undefined);
      assert.equal(payload.purpose,'design');assert.equal(payload.page,'post');assert.ok(!JSON.stringify(payload).includes('9fa3e'));
      requests.push({siteTheme:payload.siteTheme,mode:payload.mode});
      return route.fulfill({response:await route.fetch()});
   }
   if(['GET','HEAD'].includes(m)&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(p))return route.continue();
   return route.abort();
 }
 if(u.origin!==admin)return route.abort();
 if(!p.startsWith('/api/'))return ['GET','HEAD','OPTIONS'].includes(m)?route.continue():route.abort();
 if(p.endsWith('/site-config/public'))return route.fulfill({json:fixture});
 if(p.endsWith('/auth/refresh'))return route.fulfill({json:{access_token:'fixture-token'}});
 if(p.endsWith('/users/me'))return route.fulfill({json:{id:745381,username:'fixture',is_superuser:true,is_active:true,email:'fixture@example.invalid'}});
 if(!['GET','HEAD','OPTIONS'].includes(m)){errors.push('unexpected write '+m+' '+p);return route.fulfill({status:403,json:{detail:'blocked test write'}})}
 return route.fulfill({json:{}});
};
try{
 for(const [width,height,mobile] of [[1600,960,false],[390,844,true]]){
   const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
   await ctx.route('**/*',fixtureRoute);
   await ctx.addInitScript(()=>{if(location.origin==='http://127.0.0.1:15173')try{localStorage.setItem('eysnter-admin-ui-style-v1',JSON.stringify({layoutMode:'paper-island',defaultTheme:'light'}))}catch{}});
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto(admin+'/md-files/new');
   await page.locator('#title').waitFor({state:'visible',timeout:30000});await page.locator('#title').fill('本地主题试验');
   await page.evaluate(()=>{document.documentElement.dataset.adminStyle='paper-island';document.documentElement.removeAttribute('data-theme')});
   await fillSource(page,body);await page.keyboard.press('Control+Home');
   if(mobile)await page.getByRole('button',{name:'仅预览',exact:true}).click();
   const f=page.frameLocator('iframe[data-article-studio-frame]'),host=page.locator('[data-article-studio-preview]');
   const theme=page.getByLabel('预览明暗'),ready=()=>poll(async()=>await host.getAttribute('data-article-studio-ready')==='true'&&await f.locator('[data-article-studio-title]').textContent()==='本地主题试验','draft preview ready');
   const metric=()=>f.locator('html').evaluate(e=>{
     const item=s=>{const node=e.querySelector(s);if(!node)return null;const r=node.getBoundingClientRect(),style=getComputedStyle(node);return {x:r.x,right:r.right,w:r.width,h:r.height,bg:style.backgroundColor,color:style.color}};
     return {theme:e.getAttribute('data-site-theme'),dark:e.classList.contains('dark'),page:getComputedStyle(e).backgroundColor,card:item('.post-card,.ij-article-sheet'),main:item('.article-studio-main'),content:item('[data-article-studio-body]'),rail:item('[data-article-studio-toc-rail]'),button:item('[data-article-studio-toc-toggle]'),panel:item('[data-article-studio-toc]'),table:item('table'),font:getComputedStyle(e.querySelector('[data-article-studio-body]')).fontFamily,bodyText:e.querySelector('[data-article-studio-body]').textContent.slice(0,100)}
   });
   await ready();assert.equal(await theme.inputValue(),'admin');
   assert.equal(await host.getAttribute('data-article-studio-template'),'real');
   const light=await poll(async()=>{const m=await metric();return m.page==='rgb(245, 241, 230)'&&m.card.bg==='rgb(255, 253, 246)'?m:false},'paper palette light');
   assert.ok(light.main.right<=light.rail.x+1&&light.card.right<=light.rail.x+1,'closed rail overlaps');
   assert.ok((await page.locator('iframe[data-article-studio-frame]').boundingBox()).height>160,'preview must allocate a readable height');
   assert.ok(!light.bodyText.includes('design example'));
   assert.equal(light.content.color,'rgb(54, 60, 50)');
   assert.equal(await f.locator('.md-preview-inline-span',{hasText:'自定义色'}).evaluate(e=>getComputedStyle(e).color),'rgb(210, 62, 113)');
   await page.screenshot({path:fileURLToPath(new URL((mobile?'mobile':'desktop')+'-closed.png',proof))});
   await f.locator('[data-article-studio-toc-toggle]').click();
   const opened=await poll(async()=>{const m=await metric();return m.panel.x>=0&&m.main.right<=m.panel.x+1&&m.main.w<light.main.w?m:false},'expanded rail squeezes preview');
   assert.ok(opened.card.right<=opened.panel.x+1&&opened.table.right<=opened.panel.x+1,'expanded content overlap');await page.screenshot({path:fileURLToPath(new URL((mobile?'mobile':'desktop')+'-open.png',proof))});
   await f.locator('[data-article-studio-toc-link]').filter({hasText:'技术选型'}).click();
   await poll(async()=>{const y=await f.locator('h2',{hasText:'技术选型'}).evaluate(e=>e.getBoundingClientRect().top);return y>=-5&&y<200},'TOC navigates to heading');
   if(!mobile)await poll(async()=>{const y=(await sourceHeadingY(page,'技术选型')).relative;return y>=0&&y<250},'TOC keeps editor scroll aligned');
   if(!mobile)await f.locator('.m3-floating-toc-close').click();await poll(async()=>await f.locator('[data-article-studio-toc]').getAttribute('aria-hidden')==='true','close');
   await page.evaluate(()=>document.documentElement.dataset.theme='dark');await ready();
   const dark=await poll(async()=>{const m=await metric();return m.dark&&m.page==='rgb(38, 46, 38)'&&m.card.bg==='rgb(48, 57, 46)'?m:false},'paper dark');
   assert.equal(light.font,dark.font,'font changed');assert.equal(dark.content.color,'rgb(237, 240, 220)');
   await theme.selectOption('auto');await ready();
   const blog=await poll(async()=>{const m=await metric();return m.theme==='island-journal'&&m.card&&!m.dark?m:false},'actual island blog seed');
   assert.equal(await host.getAttribute('data-article-studio-color-mode'),'blog');
   await theme.selectOption('dark');await ready();await poll(async()=>{const m=await metric();return m.dark&&m.theme==='island-journal'},'dark island blog');
   await theme.selectOption('admin');await ready();
   if(!mobile){
     await page.getByRole('button',{name:'仅预览',exact:true}).click();await page.getByRole('slider',{name:'预览宽度',exact:true}).waitFor({state:'visible'});
     await page.getByRole('button',{name:'纯编辑',exact:true}).click();assert.equal(await page.getByRole('slider',{name:'预览宽度',exact:true}).isVisible(),false);
     assert.equal(await readSource(page),body);
     await page.getByRole('button',{name:'全屏写作',exact:true}).click();await poll(async()=>await page.locator('.article-workbench').getAttribute('data-fullscreen')==='true','fullscreen');
     assert.equal(await page.getByRole('button',{name:'纯编辑',exact:true}).getAttribute('aria-pressed'),'true');
     await page.getByRole('button',{name:'仅预览',exact:true}).click();await ready().catch(async e=>{console.log('fullscreen diagnostic',await host.evaluate(n=>({attrs:[...n.attributes].map(x=>[x.name,x.value]),width:n.clientWidth,height:n.clientHeight,html:n.innerHTML.slice(0,300)})),await f.locator('html').evaluate(n=>({text:n.body?.textContent?.slice(0,500),title:n.querySelector('[data-article-studio-title]')?.textContent})).catch(x=>x.message),errors);await page.screenshot({path:fileURLToPath(new URL('fullscreen-failure.png',proof))});throw e});assert.equal(await theme.inputValue(),'admin');
   }
   tests.push({width,light,opened,dark,blog});await ctx.close();
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({tests,requests,errors},null,2));
}finally{await browser.close()}
