import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const admin='http://127.0.0.1:15173',front='http://127.0.0.1:13471';
const out=new URL('../../.local/unified-appearance-editor/',import.meta.url);
const token='FIXTURE_AUTH_MUST_NOT_ESCAPE',privateMarker='FIXTURE_PRIVATE_MUST_NOT_ESCAPE';
const publicName='公开测试博客';
const publicTitles=Array.from({length:12},(_,i)=>'公开文章编号 '+String(i+1).padStart(2,'0'));
const liveSentinel='独立真实前台响应';
const baseSettings={theme:{hue:121,defaultMode:'light',wallpaperMode:'none'},layout:{listMode:'list',coverPosition:'right',cardMetaStyle:'plain'},fonts:{baseFontSize:16,cardTitleSize:20},sidebar:{arrangement:'dual',side:'left',enable:true,profileCardStyle:'reference',tagChipStyle:'outlined'},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'},{id:'announcement',slot:'top'}],right:[{id:'tags',slot:'sticky',collapseAfter:6}]},post:{left:[{id:'profile',slot:'top'}],right:[{id:'toc',slot:'sticky'}]}},extras:{cursorCustomUrl:'https://bad.example/'+privateMarker},article:{licenseEnable:true,licenseUrl:'https://bad.example/'+privateMarker}};
let settings=structuredClone(baseSettings),writes=0,publicCount=12,forceFailure=false;
const requests=[],mutations=[],leaked=[],external=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1600,height:1000}});
const page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));
const cors={'Access-Control-Allow-Origin':admin,'Access-Control-Allow-Methods':'POST,OPTIONS,GET','Access-Control-Allow-Headers':'Content-Type'};
const escape=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function postCard(title,i){
 return '<article class="m3-blog-postcard"><h2 class="m3-blog-postcard__title">'+escape(title)+'</h2><p class="m3-blog-postcard__desc">公开摘要 '+i+'</p><div class="m3-blog-postcard__plain-meta"><span>2026-12-22</span><span>demo</span></div><div class="m3-blog-postcard__tags"><a>公开标签</a></div><div class="m3-blog-postcard__cover"><img src="https://never-fetch.example/pixel.png" onerror="window.__previewExecuted=true"/></div></article>';
}
function html(body,live=false){
 const scope=body.page||'home',a=body.appearance||{},style=escape(a.sidebar?.profileCardStyle||'reference');
 const cards=publicTitles.slice(0,live?publicCount:Math.min(publicCount,10)).map(postCard).join('')||(!live?'<article data-design-example="true"><h2>设计示例文章</h2><p>示例，不是博客实际文章。</p></article>':'');
 const center=scope==='home'||scope==='default'?'<div class="m3e-post-list m3e-post-list--'+escape(a.layout?.listMode||'list')+'">'+cards+'</div>':(live?'<article><h1>公开文章详情</h1><p>公开正文专属内容</p></article>':'<article style="max-width:'+Number(a.layout?.articleMaxWidth||800)+'px;font-size:'+Number(a.fonts?.baseFontSize||16)+'px;line-height:'+Number(a.fonts?.articleLineHeight||1.6)+'"><h1>Markdown 教学示例</h1><p>教程只用于设计展示。</p><h2>第二节</h2><pre><code>let x=1;</code></pre><table><tr><td>设计示例表</td></tr></table></article>');
 return '<!doctype html><html data-appearance-preview-purpose="'+(live?'live':'design')+'" lang="zh-CN"><head><style>:root{--mc-primary:#34785a;--mc-on-surface:#223322;--mc-on-surface-variant:#667766;--mc-primary-container:#ddefdd;} #main-layout{display:grid;font-size:18px; padding:12px}</style></head><body><header id="navbar"><a href="/"><span class="text-lg">'+publicName+'</span></a><div class="top-app-bar__nav-group"><a class="top-app-bar__nav-link top-app-bar__nav-link--active">首页</a></div></header><main id="main-layout"><aside class="m3-profile m3-profile--'+style+'"><strong class="m3-profile__name">公共作者</strong><span class="m3-profile__bio">公开简介</span></aside><widget-layout data-id="tags"><div class="m3-blog-taglist"><a>公开标签</a><a>前端</a></div></widget-layout><div id="swup-container" data-current-page="'+escape(scope)+'">'+center+(live?'<p id="live-sentinel">'+liveSentinel+'</p>':'')+'</div></main><script>window.__previewExecuted=true</script></body></html>';
}
await context.route('**/*',async route=>{
 const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
 if(url.origin===front){
   const h=await req.allHeaders();
   if(h.authorization||h.cookie||req.url().includes(token)||req.url().includes(privateMarker)) leaked.push('public credentials/private request');
   if(/^\/_appearance-preview\/?$/.test(path)){
     if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
     if(method==='POST'){
       const body=req.postDataJSON();requests.push(body);
       if(JSON.stringify(body).includes(token)||JSON.stringify(body).includes(privateMarker)||Object.hasOwn(body.appearance||{},'extras'))leaked.push('private draft forwarded');
       if(forceFailure)return route.fulfill({status:503,json:{error:'fixture unavailable'},headers:cors});
       assert.ok(['live','design'].includes(body.purpose),'purpose field missing');const live=body.purpose==='live';
       return route.fulfill({json:{purpose:body.purpose,html:html(body,live),path:body.page==='post'?'/posts/fixture/':'/'},headers:cors});
     }
   }
   if(!['GET','HEAD','OPTIONS'].includes(method))mutations.push(method+' '+path);
   return route.abort();
 }
 if(url.origin!==admin){
   if(!['about:','data:','blob:'].includes(url.protocol))external.push(url.origin);
   return route.abort();
 }
 if(!path.includes('/api/v1/')){
   if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.abort();}
   return route.continue();
 }
 let data={};
 if(path.endsWith('/auth/refresh'))data={access_token:token};
 else if(path.endsWith('/users/me'))data={id:17,username:'fixture',is_active:true,is_superuser:true};
 else if(path.endsWith('/site-config/appearance')){if(method==='PUT'){writes++;settings=req.postDataJSON().settings;}data={settings};}
 else if(!['GET','HEAD','OPTIONS'].includes(method)){mutations.push(method+' '+path);return route.fulfill({status:405,json:{}});}
 return route.fulfill({json:data});
});
const studio=page.locator('.ws-studio'),canvas=page.locator('.ws-canvas'),library=page.locator('.ws-library'),inspector=page.locator('.ws-inspector');
const widget=id=>canvas.locator('[data-studio-widget="'+id+'"]');
const scope=key=>page.getByRole('combobox',{name:'页面组件作用域'}).selectOption(key);
const wait=async el=>{await el.waitFor({state:'visible',timeout:20000});assert.ok(await el.isVisible());};
const poll=async(fn,msg,ms=15000)=>{const end=Date.now()+ms;let last;while(Date.now()<end){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await page.waitForTimeout(120);}throw Error(msg+' (last '+last+')');};
async function open(){await page.goto(admin+'/appearance?tab=widgets');await wait(studio);}
async function screenshot(name){await page.screenshot({path:fileURLToPath(new URL(name+'.png',out))});}

const designFrame=()=>canvas.frameLocator('.wsp-live-center');
const bodyRoot=()=>designFrame().locator('html');
const frameEl=()=>canvas.locator('.wsp-live-center');
async function ready(){await poll(async()=>await studio.getAttribute('data-public-preview-status')==='ready','design dataset not ready');await wait(frameEl());await poll(async()=>await bodyRoot().getAttribute('data-appearance-preview-purpose')==='design','missing design marker');}
async function lastDesign(predicate){return poll(()=>requests.findLast(r=>r.purpose==='design'&&predicate(r)),'design renderer did not receive current draft');}
async function selectContext(kind,button){await page.getByRole('button',{name:button,exact:true}).click();await wait(inspector);assert.equal(await studio.getAttribute('data-studio-context'),kind);}
const field=name=>inspector.getByLabel(name,{exact:true});
async function range(name,v){await field(name).fill(String(v));await poll(async()=>await field(name).inputValue()===String(v),'range update '+name);}
async function closeProperties(){if(await inspector.isVisible())await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();await inspector.waitFor({state:'hidden'});}
async function designIsolation(){assert.equal(await frameEl().getAttribute('sandbox'),'allow-scripts');assert.ok(await frameEl().evaluate(e=>e.hasAttribute('credentialless')));assert.equal(await designFrame().locator('script').count(),1);const trusted=designFrame().locator('script');assert.ok(await trusted.evaluate(e=>!!e.nonce&&e.textContent.includes('studio:center-height')&&e.textContent.includes('postMessage')));assert.equal(await designFrame().locator('iframe,object,embed').count(),0);assert.equal(await designFrame().locator('[onerror]').count(),0);assert.equal(await designFrame().locator('img[src*="never-fetch"]').count(),0);}
try {
 await mkdir(out,{recursive:true});await open();await ready();
 assert.equal(await studio.getAttribute('data-preview-dataset'),'design');
 const shown=await designFrame().locator('.m3-blog-postcard__title').allTextContents();
 assert.deepEqual(shown,publicTitles.slice(0,10));await designIsolation();
 await screenshot('desktop-home');
 await selectContext('article','选择：文章列表卡片');
 await field('文章列表布局').selectOption('grid');await field('网格卡片最小宽度').selectOption('compact');
 await lastDesign(r=>r.appearance.layout.listMode==='grid'&&r.appearance.layout.cardWidth==='compact');
 await poll(async()=>await designFrame().locator('.m3e-post-list--grid').count()===1,'iframe grid did not switch');
 await closeProperties();
 await selectContext('page','页面布局');await range('侧栏宽度',20);await radiusOrPage();
 await lastDesign(r=>r.appearance.layout.sidebarWidth===20);
 assert.equal(await canvas.locator('.ws-paper').evaluate(el=>el.style.getPropertyValue('--ws-sidebar-size')),'320px');
 await closeProperties();
 await selectContext('theme','全局主题');await range('主题色相',257);await field('默认明暗').selectOption('dark');await field('卡片圆角').selectOption('rounded');
 await lastDesign(r=>r.appearance.theme.hue===257&&r.appearance.theme.defaultMode==='dark'&&r.appearance.layout.cardRadius==='rounded');
 assert.equal(await canvas.locator('.ws-paper').getAttribute('data-design-theme'),'dark');
 assert.equal(await canvas.locator('.ws-paper').evaluate(el=>el.style.getPropertyValue('--ws-card-radius')),'22px');
 await screenshot('desktop-theme');console.log('PASS list/page/theme');
 await closeProperties();await page.waitForTimeout(250);console.log('before widget',await studio.getAttribute('data-panel'),await studio.getAttribute('data-studio-context'),await widget('profile').boundingBox());await widget('profile').click();await page.waitForTimeout(250);console.log('after widget',await studio.getAttribute('data-panel'),await studio.getAttribute('data-studio-context'),await page.evaluate(()=>document.activeElement?.outerHTML?.slice(0,180)));await screenshot('diagnostic-widget');await wait(inspector);assert.equal(await studio.getAttribute('data-studio-context'),'widget');
 const minimal=inspector.locator('[data-style-kind="profile"][data-style-value="minimal"]');await minimal.click();
 assert.equal(await widget('profile').locator('[data-preview-widget="profile"]').getAttribute('data-preview-style'),'minimal');assert.equal(writes,0);
 console.log('PASS widget');await closeProperties();
 await scope('post');await ready();
 assert.match(await designFrame().locator('article h1').textContent(),/Markdown 教学示例/);assert.equal(await designFrame().locator('pre code').count(),1);assert.equal(await designFrame().locator('table').count(),1);
 assert.equal(await designFrame().getByText('公开正文专属内容',{exact:true}).count(),0);
 await selectContext('article','选择：文章排版');await range('文章正文最大宽度',720);await range('正文字号',19);await range('正文行高',1.8);
 await lastDesign(r=>r.page==='post'&&r.appearance.layout.articleMaxWidth===720&&r.appearance.fonts.baseFontSize===19&&r.appearance.fonts.articleLineHeight===1.8);
 await poll(async()=>await designFrame().locator('article').evaluate(e=>getComputedStyle(e).fontSize)==='19px','article visible size not updated');
 await screenshot('desktop-article');console.log('PASS tutorial and article typography');
 assert.equal(writes,0);await closeProperties();
 await page.getByRole('button',{name:'实站预览',exact:true}).click();
 const liveFrame=page.frameLocator('[data-appearance-live-frame]');
 await poll(async()=>await liveFrame.locator('#live-sentinel').count()===1,'independent live preview missing');
 assert.equal(await liveFrame.getByText('Markdown 教学示例',{exact:true}).count(),0);
 assert.equal(await liveFrame.locator('html').getAttribute('data-appearance-preview-purpose'),'live');
 assert.equal(await page.locator('[data-appearance-live-frame]').getAttribute('sandbox'),'');
 assert.ok(requests.some(r=>r.purpose==='live'));
 await page.getByRole('button',{name:'关闭实时预览',exact:true}).click();
 const save=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));
 await page.getByRole('button',{name:'保存配置',exact:true}).click();await save;
 assert.equal(writes,1);assert.equal(settings.theme.hue,257);assert.equal(settings.layout.articleMaxWidth,720);assert.equal(settings.fonts.baseFontSize,19);assert.equal(settings.sidebar.profileCardStyle,'minimal');
 await open();await ready();await selectContext('theme','全局主题');assert.equal(await field('主题色相').inputValue(),'257');await closeProperties();
 await page.setViewportSize({width:390,height:844});await poll(async()=>await canvas.locator('.ws-viewport').getAttribute('data-device')==='mobile','mobile device did not switch');
 await selectContext('theme','全局主题');const box=await inspector.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=391);await screenshot('mobile-theme');
 await closeProperties();await page.getByRole('button',{name:'列表编排',exact:true}).click();await wait(page.locator('.pwm-board'));await page.getByRole('button',{name:'可视画布',exact:true}).click();await wait(canvas);
 await page.setViewportSize({width:1600,height:1000});
 for(const n of [3,0]){publicCount=n;await open();await ready();assert.equal(await designFrame().locator('.m3-blog-postcard__title').count(),n);assert.equal(await designFrame().locator('[data-design-example]').count(),n===0?1:0);}
 forceFailure=true;await open();await poll(async()=>await studio.getAttribute('data-public-preview-status')==='unavailable','failed design fixture not exposed');assert.equal(await canvas.locator('.wsp-live-center').count(),0);
 assert.equal(writes,1);assert.deepEqual(mutations,[]);assert.deepEqual(leaked,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log('PASS unified appearance editor: <=10 actual design summaries, empty fixture and distinct failure, tutorial, iframe security, all four contexts, immediate draft/readback/save, real-preview separation, mobile and list; no live writes.');
} finally {await browser.close();}
async function radiusOrPage(){await range('双侧栏页面最大宽度',90);}
