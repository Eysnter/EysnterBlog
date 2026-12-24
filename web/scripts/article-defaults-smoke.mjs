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
const baseSettings={theme:{hue:121,defaultMode:'light',wallpaperMode:'none'},layout:{listMode:'grid',coverPosition:'left',cardMetaStyle:'top-text',pageSize:18,cardRadius:'pill',globalCoverDisplay:'hide',articleMaxWidth:980,coverCategoryBadgeMode:'all',showCoverCategoryBadge:true},fonts:{baseFontSize:19,cardTitleSize:25,articleLineHeight:2.05,codeFontSize:17},sidebar:{arrangement:'dual',side:'left',enable:true,profileCardStyle:'reference',tagChipStyle:'outlined',tagSortMode:'alpha'},pageWidgets:{home:{left:[{id:'profile',slot:'top'},{id:'calendar',slot:'top'},{id:'announcement',slot:'top'}],right:[{id:'tags',slot:'top',collapseAfter:19}]},post:{left:[{id:'profile',slot:'top'}],right:[{id:'toc',slot:'sticky'},{id:'tags',slot:'sticky',collapseAfter:29}]}},extras:{cursorCustomUrl:'https://bad.example/'+privateMarker},article:{entranceMotion:'none',tocDepth:6,licenseEnable:false,licenseName:'Fixture personal copyright',licenseUrl:'https://bad.example/'+privateMarker}};
let settings=structuredClone(baseSettings),writes=0,publicCount=12,forceFailure=false,failNextSave=false,attempts=0,saveDelay=0;
const requests=[],mutations=[],leaked=[],external=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1733,height:1100}});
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
       try{return await route.fulfill({response:await route.fetch()})}catch{return route.abort().catch(()=>{})}
     }
   }
   if(!['GET','HEAD','OPTIONS'].includes(method))mutations.push(method+' '+path);
   if((method==='GET'||method==='HEAD')&&/^\/(?:_astro|assets|images|fonts|media\/assets|shell-styles)\//.test(path))return route.continue();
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
 else if(path.endsWith('/site-config/appearance')){if(method==='PUT'){attempts++;if(failNextSave){failNextSave=false;return route.fulfill({status:500,json:{detail:'fixture failure'}})}const payload=req.postDataJSON().settings;if(saveDelay)await new Promise(r=>setTimeout(r,saveDelay));writes++;settings=payload;}data={settings};}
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

const browserDialogs=[];let decision='dismiss';
page.on('dialog',async d=>{browserDialogs.push(d.type());try{decision==='accept'?await d.accept():await d.dismiss()}catch{}});
const col=id=>canvas.locator('[data-studio-column="'+id+'"]');
const ordering=id=>col(id).locator('[data-studio-widget]').evaluateAll(els=>els.map(e=>e.dataset.studioWidget));
const lib=id=>library.locator('[data-library-widget="'+id+'"]');
const status=()=>page.locator('.appearance-widget-status');
const save=page.getByRole('button',{name:'保存配置',exact:true});
const scopeSelect=page.getByRole('combobox',{name:'页面组件作用域'});
async function closeAllPanels(){if(await inspector.isVisible())await inspector.getByRole('button',{name:'关闭属性',exact:true}).click();if(await library.isVisible())await library.getByRole('button',{name:'关闭组件库',exact:true}).click();}
async function add(id){await closeAllPanels();await page.getByRole('button',{name:'组件库',exact:true}).click();await wait(library);await lib(id).click();await wait(widget(id));}
async function selectWidget(id){await closeAllPanels();await widget(id).click();await wait(inspector);}
async function nav(tab){const link=page.locator('a[href="/appearance?tab='+tab+'"]').first();await wait(link);await link.click();await poll(()=>page.url().includes('tab='+tab),'could not navigate appearance '+tab);}
async function openWidgets(){await page.goto(admin+'/appearance?tab=widgets');await wait(studio);}
async function dirty(){await poll(async()=>await status().getAttribute('class').then(s=>s.includes('dirty')),'appearance not dirty');}
async function clean(){await poll(async()=>!(await status().getAttribute('class')).includes('dirty'),'appearance still dirty');}
async function snapshot(){return {left:await ordering('left'),right:await ordering('right')};}
const root=page.locator('.appearance-page');
const undo=()=>page.locator('.appearance-history-actions').getByRole('button',{name:'撤销',exact:true}).filter({visible:true}).last();
const redo=()=>page.locator('.appearance-history-actions').getByRole('button',{name:'重做',exact:true}).filter({visible:true}).last();
const depths=async()=>[Number(await root.getAttribute('data-undo-depth')),Number(await root.getAttribute('data-redo-depth'))];
async function depth(u,r){await poll(async()=>{const d=await depths();return d[0]===u&&d[1]===r;},'history depth expected '+u+','+r+' got '+JSON.stringify(await depths()));}
async function undoStep(){await undo().click();}
async function redoStep(){await redo().click();}
async function keyChord(k){await page.locator('body').click({position:{x:2,y:2}});await page.keyboard.press(k);}
async function sameSnapshot(expected){await poll(async()=>JSON.stringify(await snapshot())===JSON.stringify(expected),'layout history mismatch');}
async function enableOriginalStyle(value){await selectWidget('profile');await inspector.locator('[data-style-kind="profile"][data-style-value="'+value+'"]').click();}
const leave=()=>page.getByRole('dialog',{name:'离开外观编辑器？'});
async function approveIfPrompt(){const d=page.locator('dialog[open][data-appearance-confirmation]');await d.waitFor({state:'visible',timeout:20000});if(await d.isVisible()){const approve=d.getByRole('button').filter({hasText:/确认|恢复|复制|放弃/}).last();await approve.click();}}
async function clickDashboard(){const link=page.locator('a.sidebar-menu-item[href="/dashboard"]');await wait(link);await link.click();}
async function keepEditing(){await wait(leave());await leave().getByRole('button',{name:'继续编辑',exact:true}).click();await leave().waitFor({state:'hidden'});}

try{
 await openWidgets();await scope('home');await page.locator('.ws-body-label').click();await wait(inspector);await depth(0,0);
 const titleRange=inspector.getByLabel('卡片标题字号',{exact:true}).filter({visible:true}).first();const listReset=inspector.getByRole('button',{name:'恢复文章列表专属设置',exact:true});const confirm=page.locator('dialog[open][data-appearance-confirmation]');
 assert.equal(await titleRange.inputValue(),'25');await listReset.click();await wait(confirm);assert.match(await confirm.innerText(),/全站封面显示策略/);await confirm.getByRole('button',{name:'取消',exact:true}).click();await depth(0,0);assert.equal(await titleRange.inputValue(),'25');
 await listReset.click();await wait(confirm);await confirm.getByRole('button',{name:'恢复默认',exact:true}).click();await depth(1,0);assert.equal(await titleRange.inputValue(),'22');await undoStep();await depth(0,1);assert.equal(await titleRange.inputValue(),'25');await redoStep();await depth(1,0);assert.equal(await titleRange.inputValue(),'22');assert.equal(writes,0);
 await closeProperties();await scope('post');await page.locator('.ws-body-label').click();await wait(inspector);const width=inspector.getByLabel('文章正文最大宽度',{exact:true}).filter({visible:true}).first();const postReset=inspector.getByRole('button',{name:'恢复文章正文专属设置',exact:true});assert.equal(await width.inputValue(),'980');await postReset.click();await wait(confirm);assert.match(await confirm.innerText(),/版权名称和链接/);await confirm.getByRole('button',{name:'恢复默认',exact:true}).click();await depth(2,0);assert.equal(await width.inputValue(),'820');await undoStep();await depth(1,1);assert.equal(await width.inputValue(),'980');await redoStep();await depth(2,0);assert.equal(await width.inputValue(),'820');assert.equal(writes,0);
 await closeProperties();await save.click();await poll(()=>writes===1,'explicit mock save');await clean();
 assert.equal(settings.fonts.cardTitleSize,22);assert.equal(settings.layout.listMode,'list');assert.equal(settings.layout.articleMaxWidth,820);assert.equal(settings.article.entranceMotion,'float');assert.equal(settings.layout.globalCoverDisplay,'hide');assert.equal(settings.layout.cardRadius,'pill');assert.equal(settings.fonts.baseFontSize,19);assert.equal(settings.fonts.articleLineHeight,2.05);assert.equal(settings.fonts.codeFontSize,17);assert.equal(settings.article.tocDepth,6);assert.equal(settings.article.licenseName,'Fixture personal copyright');assert.equal(settings.article.licenseUrl,baseSettings.article.licenseUrl);assert.deepEqual(settings.pageWidgets.home,baseSettings.pageWidgets.home);assert.deepEqual(settings.pageWidgets.post,baseSettings.pageWidgets.post);assert.deepEqual(leaked,[]);assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);console.log('PASS article list/post exclusive reset, confirm/cancel, discrete undo/redo, shared defaults and legal data preserved; explicit mock save only');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close()}