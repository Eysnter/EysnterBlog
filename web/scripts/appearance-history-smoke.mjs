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
let settings=structuredClone(baseSettings),writes=0,publicCount=12,forceFailure=false,failNextSave=false,attempts=0,saveDelay=0;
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
 await openWidgets();await depth(0,0);assert.equal(await undo().isDisabled(),true);assert.equal(await redo().isDisabled(),true);
 const initial=await snapshot();assert.deepEqual(initial,{left:['profile','calendar','announcement'],right:['tags']});
 // Add, undo, redo, delete and branching are one entry each.
 await add('quote');await depth(1,0);const withQuote=await snapshot();
 await undoStep();await depth(0,1);await sameSnapshot(initial);await redoStep();await depth(1,0);await sameSnapshot(withQuote);
 await selectWidget('quote');await inspector.getByRole('button',{name:'移除组件',exact:true}).click();await depth(2,0);await sameSnapshot(initial);
 await undoStep();await depth(1,1);await sameSnapshot(withQuote);
 await closeAllPanels();await add('weather');await depth(2,0);assert.equal(await redo().isDisabled(),true);
 await undoStep();await depth(1,1);await sameSnapshot(withQuote);await redoStep();await depth(2,0);
 await closeAllPanels();await widget('profile').dragTo(widget('tags'),{sourcePosition:{x:12,y:12},targetPosition:{x:10,y:8}});
 await depth(3,0);assert.ok((await ordering('right')).includes('profile'));
 await undoStep();await depth(2,1);assert.ok((await ordering('left')).includes('profile'));await redoStep();await depth(3,0);
 // Scope switch, device and layout mode are presentation only.
 await scope('post');await depth(3,0);await page.getByRole('button',{name:'手机视图',exact:true}).click();await depth(3,0);
 await page.getByRole('button',{name:'桌面视图',exact:true}).click();await scope('home');await depth(3,0);
 // Global settings survive view switch. Contextual profile change, original theme change, undo across pages.
 await enableOriginalStyle('minimal');await depth(4,0);
 assert.equal(await widget('profile').locator('[data-preview-widget]').getAttribute('data-preview-style'),'minimal');
 await closeAllPanels();await nav('theme');await depth(4,0);
 const lock=page.locator('.appearance-switch-row').filter({hasText:'锁定访客调色板按钮'}).getByRole('switch');
 const priorLock=await lock.getAttribute('aria-checked');await lock.click();await depth(5,0);
 await undoStep();await depth(4,1);assert.equal(await lock.getAttribute('aria-checked'),priorLock);
 await redoStep();await depth(5,0);
 // Slider changes with one pointer gesture produce just one history snapshot; native range/key editing does not invoke global undo.
 const slider=page.locator('.appearance-hue-slider');await slider.scrollIntoViewIfNeeded();const sliderStart=await slider.inputValue();const b=await slider.boundingBox();
 await page.mouse.move(b.x+b.width*.30,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width*.70,b.y+b.height/2,{steps:12});await page.mouse.up();
 await depth(6,0);const sliderEnd=await slider.inputValue();assert.notEqual(sliderEnd,sliderStart);
 await slider.focus();await page.keyboard.press('Control+z');await depth(6,0);assert.equal(await slider.inputValue(),sliderEnd);
 await undoStep();await depth(5,1);assert.equal(await slider.inputValue(),sliderStart);await redoStep();await depth(6,0);
 // Focus/input grouping and native text undo are independent of global history.
 const textField=page.getByPlaceholder('例如：Eysnter Blog');await textField.scrollIntoViewIfNeeded();const textBefore=await textField.inputValue();
 await textField.focus();await textField.pressSequentially('QA title',{delay:45});await textField.blur();await depth(7,0);
 const textAfter=await textField.inputValue();assert.notEqual(textAfter,textBefore);
 await undoStep();await depth(6,1);assert.equal(await textField.inputValue(),textBefore);await redoStep();await depth(7,0);assert.equal(await textField.inputValue(),textAfter);
 await textField.focus();await textField.pressSequentially('X',{delay:15});const nativeDepth=await depths();await textField.press('Control+z');assert.equal(await textField.inputValue(),textAfter);assert.ok((await depths())[0]>=nativeDepth[0]-1,'text undo unexpectedly reversed global unrelated state');
 await textField.blur();
 // Keyboard global undo/redo and shortcuts on a safe non-editable element.
 await nav('widgets');await closeAllPanels();
 let [u,r]=await depths();assert.ok(u>0);await keyChord('Control+z');await depth(u-1,r+1);await keyChord('Control+Shift+z');await depth(u,r);
 // Failure leaves draft/history, then successful save starts new baseline.
 assert.equal(writes,0);failNextSave=true;const attempt1=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));await save.click();await attempt1;await poll(async()=>!(await save.isDisabled()),'save failure not settled');await depth(u,r);assert.equal(writes,0);assert.equal(attempts,1);
 const attempt2=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));await save.click();await attempt2;await depth(0,0);await clean();assert.equal(writes,1);assert.equal(attempts,2);
 const persisted=await snapshot();await page.reload();await wait(studio);await depth(0,0);await sameSnapshot(persisted);
 // An edit made while save is in flight must remain dirty and undo only to the accepted saved baseline.
 await add('categories');await depth(1,0);const sentBaseline=await snapshot();saveDelay=5000;
 const pending=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/site-config/appearance'));
 await save.click();await poll(async()=>attempts===3&&await undo().isDisabled()&&await redo().isDisabled(),'mock delayed save not in progress');
 await clickDashboard();await wait(leave());assert.ok(await leave().getByRole('button',{name:'放弃修改并离开',exact:true}).isDisabled());await keepEditing();
 await add('series');await pending;saveDelay=0;await depth(1,0);assert.ok((await ordering('left')).includes('series')||(await ordering('right')).includes('series'));
 await undoStep();await depth(0,1);await sameSnapshot(sentBaseline);await clean();assert.equal(writes,2);assert.equal(attempts,3);
 const persistedAfterInflight=await snapshot();await page.reload();await wait(studio);await depth(0,0);await sameSnapshot(persistedAfterInflight);
 // Reset and copy are reversible per-page; abandoning all drafts clears history.
 await scope('friends');const f=await snapshot();await add('quote');await depth(1,0);
 await page.locator('.pwm-layout-menu summary').click();await page.getByRole('button',{name:'恢复本页布局',exact:true}).click();await approveIfPrompt();await depth(2,0);assert.equal(await widget('quote').count(),0);
 await undoStep();await depth(1,1);await wait(widget('quote'));
 await page.locator('.pwm-layout-menu summary').click();await page.getByRole('combobox',{name:'复制其他页面布局'}).selectOption('home');await approveIfPrompt();await depth(2,0);
 await undoStep();await depth(1,1);await wait(widget('quote'));
 await scope('home');await sameSnapshot(persistedAfterInflight);await dirty();await page.locator('dialog[open]').waitFor({state:'hidden'});
 // Explicit discard is a destructive draft-only decision; reject first, then approve.
 const discardButton=page.getByRole('button',{name:'放弃',exact:true});await discardButton.focus();await discardButton.press('Enter');
 // guard implementation may use native confirm or custom dialog; only approve through mock UI.
 const discardDialog=page.getByRole('dialog',{name:'放弃未保存的修改？'});await wait(discardDialog);const db=await discardDialog.boundingBox();const vp=page.viewportSize();assert.ok(Math.abs(db.x+db.width/2-vp.width/2)<4&&Math.abs(db.y+db.height/2-vp.height/2)<4,'confirmation dialog not centered');
 if(await discardDialog.isVisible()){const cancel=discardDialog.getByRole('button',{name:/取消|继续编辑/});await cancel.click();}
 await depth(1,1);
 decision='accept';await discardDialog.waitFor({state:'hidden'});await discardButton.focus();await discardButton.press('Enter');await wait(discardDialog);await discardDialog.getByRole('button',{name:'放弃修改',exact:true}).click();
 await depth(0,0);await clean();await sameSnapshot(persistedAfterInflight);
 // Fullscreen history buttons and mobile UI.
 await page.getByRole('button',{name:'全屏编辑',exact:true}).click();await poll(async()=>!!(await page.evaluate(()=>document.fullscreenElement)),'fullscreen not entered');
 await add('latest-moments');await depth(1,0);assert.ok(await undo().evaluate(e=>document.fullscreenElement?.contains(e)));await undoStep();await depth(0,1);
 await page.getByRole('button',{name:'退出全屏编辑',exact:true}).click();await page.setViewportSize({width:390,height:844});await poll(async()=>await canvas.locator('.ws-viewport').getAttribute('data-device')==='mobile','mobile mode missing');
 await redoStep();await depth(1,0);await wait(widget('latest-moments'));await undoStep();await depth(0,1);
 // Leaving through sidebar and browser back creates a custom guard, whereas tab changes stay inside the editor.
 await page.setViewportSize({width:1600,height:1000});await closeAllPanels();
 await add('stats');await depth(1,0);
 await nav('theme');assert.equal(await leave().count(),0);await nav('widgets');await wait(widget('stats'));
 await clickDashboard();await wait(leave());assert.equal(page.url().includes('/appearance'),true);await keepEditing();await wait(widget('stats'));await depth(1,0);
 await clickDashboard();await wait(leave());await page.keyboard.press('Escape');await leave().waitFor({state:'hidden'});await wait(widget('stats'));
 // Native reload prompt cancels without losing draft; accept reload only after verifying.
 decision='dismiss';const beforeCount=browserDialogs.length;await page.reload({waitUntil:'domcontentloaded'}).catch(()=>{});await poll(()=>browserDialogs.length>beforeCount,'no native beforeunload');assert.equal(browserDialogs.at(-1),'beforeunload');await wait(widget('stats'));
 decision='accept';await page.reload();await wait(studio);await depth(0,0);assert.equal(await widget('stats').count(),0);
 // Establish cross-module history for browser Back guard.
 await clickDashboard();await poll(()=>page.url().includes('/dashboard'),'clean route should navigate without guard');assert.equal(await leave().count(),0);
 const widgetsLink=page.locator('a[href="/appearance?tab=widgets"]').first();await wait(widgetsLink);await widgetsLink.click();await wait(studio);await add('stats');await depth(1,0);
 await page.evaluate(()=>history.back());await wait(leave());await keepEditing();await wait(widget('stats'));await depth(1,0);
 await clickDashboard();await wait(leave());await leave().getByRole('button',{name:'放弃修改并离开',exact:true}).click();await poll(()=>page.url().includes('/dashboard'),'explicit discard and leave failed');
 await widgetsLink.click();await wait(studio);await depth(0,0);assert.equal(await widget('stats').count(),0);
 console.log('PASS marked draft beforeunload/back/link/tab/keep-editing/discard-and-leave guards');
 assert.equal(writes,2);assert.deepEqual(leaked,[]);assert.deepEqual(mutations,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log('PASS appearance history global scope, snapshot operations, coalescing, keyboard/native input, failure/success save, reset/copy/discard, fullscreen/mobile');
}finally{await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();}
